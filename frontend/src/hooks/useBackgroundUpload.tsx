import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError, apiErrorMessage } from '../api/client';
import { Collections } from '../api/collections';
import { Photos } from '../api/photos';
import { isTerminal, Uploads, type UploadErrorItem, type UploadStatus } from '../api/uploads';
import i18n from '../i18n';
import { readExif, type ExifInfo } from '../upload/exif';
import { HashCache, hashCacheKey } from '../upload/hashCache';
import { resizeImage, sha256Hex } from '../upload/image';
import {
  BATCH_SIZE, chunk, diffKeys, photoKey, selectFiles,
  type FileMeta, type HashedCandidate, type Summary,
} from '../upload/plan';
import { ANALYSIS_CONCURRENCY, mapPool } from '../upload/pool';
import { followStatus } from '../upload/progress';
import { cancelOnServer } from '../upload/cancel';
import { isAbortError, withRetry } from '../upload/retry';
import { clearSession, loadSession, saveSession, type UploadSession } from '../upload/session';
import { throttle } from '../upload/throttle';
import { clearCache } from '../lib/queryCache';

export type { FileMeta } from '../upload/plan';

export type UploadStage = 'idle' | 'scanning' | 'confirm' | 'uploading' | 'done' | 'error' | 'cancelled';
/** Étape fine : nettoyage + lecture des hashes, analyse locale, envoi des lots, traitement serveur. */
export type UploadPhase = 'cleaning' | 'analysing' | 'sending' | 'processing';

export interface UploadState {
  stage: UploadStage;
  phase?: UploadPhase;
  /** Analyse : fichiers analysés. Envoi : images traitées par le serveur. */
  current: number;
  total: number;
  collectionId: number | null;
  /** Lots envoyés / total (stage='uploading'). */
  batches?: { sent: number; total: number };
  /** Dernier statut serveur connu. */
  status?: UploadStatus;
  /** Échecs côté navigateur (fichier illisible au redimensionnement). */
  clientErrors?: UploadErrorItem[];
  /** Upload retrouvé au rechargement alors que tous les lots n'avaient pas été envoyés. */
  interrupted?: boolean;
  error?: string;
  /** Annulation demandée, en attente du serveur (rollback). */
  cancelling?: boolean;
  /** Annulation refusée (trop tard) ou impossible : message affiché, l'import continue. */
  cancelError?: string;
  /** Résumé à confirmer (stage='confirm'). */
  pending?: { summary: Summary; rootCount: number };
}

interface UploadContextValue {
  state: UploadState;
  /** true tant qu'un import est en cours (un nouvel import est alors refusé). */
  busy: boolean;
  /** Ouvre le sélecteur de dossier → analyse → stage='confirm'. */
  pickFolder: (collectionId: number) => void;
  /** Lance l'envoi après confirmation. Tourne en arrière-plan. */
  confirm: () => Promise<void>;
  cancel: () => void;
  /**
   * Annule l'import à toute étape avant la finalisation : arrêt local (analyse/confirmation)
   * ou abandon des envois + rollback serveur.
   */
  cancelUpload: () => Promise<void>;
  /** Revient à idle (ferme le toast final ou abandonne une reprise). */
  reset: () => void;
  /** Incrémenté à chaque fin d'import : à inclure dans les dépendances de re-fetch. */
  dataVersion: number;
}

interface UploadItem { file: File; meta: FileMeta }
interface PendingUpload { collectionId: number; items: UploadItem[]; toDelete: string[] }
type Analysed = HashedCandidate<File> & { exif: ExifInfo | null };

const IDLE: UploadState = { stage: 'idle', current: 0, total: 0, collectionId: null };
const DONE_AUTO_HIDE_MS = 5_000;

const Ctx = createContext<UploadContextValue | null>(null);

export function BackgroundUploadProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UploadState>(IDLE);
  const [dataVersion, setDataVersion] = useState(0);
  const pendingRef = useRef<PendingUpload | null>(null);
  const collectionIdRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stopFollowRef = useRef<(() => void) | null>(null);
  /** Envoi des lots en cours : déclenche l'alerte beforeunload. */
  const sendingRef = useRef(false);
  const finishedRef = useRef(false);
  const clientErrorsRef = useRef<UploadErrorItem[]>([]);
  /** Upload dont l'identifiant a été (ou va être) envoyé au serveur. */
  const activeUploadRef = useRef<{ uploadId: string; collectionId: number } | null>(null);
  /** Interrompt les envois en cours et la boucle de retry. */
  const abortRef = useRef<AbortController | null>(null);
  /** Incrémenté à l'annulation : une analyse en cours n'a plus d'effet. */
  const scanTokenRef = useRef(0);

  const stopFollow = useCallback(() => {
    stopFollowRef.current?.();
    stopFollowRef.current = null;
  }, []);

  /** Fin d'un import annulé : toast « aucune modification ». */
  const finishCancelled = useCallback((collectionId: number | null, reload: boolean) => {
    finishedRef.current = true;
    stopFollow();
    clearSession();
    sendingRef.current = false;
    activeUploadRef.current = null;
    abortRef.current = null;
    pendingRef.current = null;
    setState({ ...IDLE, stage: 'cancelled', collectionId });
    if (reload) { clearCache(); setDataVersion((v) => v + 1); }
    setTimeout(() => setState((prev) => (prev.stage === 'cancelled' ? IDLE : prev)), DONE_AUTO_HIDE_MS);
  }, [stopFollow]);

  const finish = useCallback((s: UploadStatus) => {
    if (finishedRef.current) return;
    if (s.status === 'cancelled') { finishCancelled(s.collectionId, true); return; }
    finishedRef.current = true;
    activeUploadRef.current = null;
    stopFollow();
    clearSession();
    sendingRef.current = false;
    const ok = s.status === 'done';
    setState((prev) => ({
      ...prev,
      stage: ok ? 'done' : 'error',
      collectionId: s.collectionId ?? prev.collectionId,
      status: s,
      current: s.processed,
      total: s.total,
      error: ok ? undefined : i18n.t('layout:upload.error.server'),
    }));
    { clearCache(); setDataVersion((v) => v + 1); }
    if (ok && s.failed === 0 && clientErrorsRef.current.length === 0) {
      setTimeout(() => setState((prev) => (prev.stage === 'done' ? IDLE : prev)), DONE_AUTO_HIDE_MS);
    }
  }, [stopFollow, finishCancelled]);

  const applyStatus = useCallback((s: UploadStatus) => {
    if (isTerminal(s.status)) { finish(s); return; }
    setState((prev) => prev.stage !== 'uploading' ? prev : {
      ...prev,
      status: s,
      current: s.processed,
      total: Math.max(prev.total, s.total),
    });
  }, [finish]);

  const follow = useCallback((uploadId: string) => {
    stopFollow();
    stopFollowRef.current = followStatus(uploadId, applyStatus);
  }, [applyStatus, stopFollow]);

  // Reprise : un upload mémorisé est relu au chargement de l'app.
  useEffect(() => {
    const session = loadSession();
    if (!session) return;
    let cancelled = false;
    resume(session);
    return () => { cancelled = true; };

    async function resume(s: UploadSession) {
      try {
        const status = await Uploads.status(s.uploadId);
        if (cancelled) return;
        finishedRef.current = false;
        clientErrorsRef.current = [];
        activeUploadRef.current = { uploadId: s.uploadId, collectionId: s.collectionId };
        setState({
          stage: 'uploading',
          phase: s.allSent ? 'processing' : 'sending',
          collectionId: s.collectionId,
          current: status.processed,
          total: status.total,
          status,
          interrupted: !s.allSent,
        });
        if (isTerminal(status.status)) finish(status);
        else follow(s.uploadId);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) clearSession();
        // Autre erreur (non connecté, réseau) : on garde la session pour plus tard.
      }
    }
  }, [finish, follow]);

  useEffect(() => () => stopFollowRef.current?.(), []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!sendingRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const pickFolder = useCallback((collectionId: number) => {
    if (!inputRef.current) {
      console.warn('Upload input pas encore monté');
      return;
    }
    // Reset la valeur pour pouvoir resélectionner le même dossier.
    inputRef.current.value = '';
    collectionIdRef.current = collectionId;
    inputRef.current.click();
  }, []);

  function onFileInputChange(ev: React.ChangeEvent<HTMLInputElement>) {
    const files = ev.target.files;
    const collectionId = collectionIdRef.current;
    if (!files || files.length === 0 || collectionId == null) return;
    void scan(collectionId, Array.from(files));
  }

  async function scan(collectionId: number, files: File[]) {
    // Un nouvel import remplace une éventuelle reprise interrompue.
    stopFollow();
    clearSession();
    activeUploadRef.current = null;
    const token = ++scanTokenRef.current;
    const alive = () => token === scanTokenRef.current;
    const { candidates, rootCount } = selectFiles(files);
    setState({ stage: 'scanning', phase: 'cleaning', current: 0, total: candidates.length, collectionId });
    const progress = throttle<number>((n) => {
      setState((s) => (s.stage === 'scanning' ? { ...s, current: n } : s));
    }, 100);
    try {
      // Nettoyage AVANT le diff (parité Django).
      await Collections.clean(collectionId).catch((e) => console.warn('Nettoyage impossible', e));
      const { keys: remoteKeys } = await Photos.hashes(collectionId);
      if (!alive()) return;
      const remote = new Set(remoteKeys.map((k) => k.normalize('NFC')));
      setState((s) => ({ ...s, phase: 'analysing' }));

      const cached = await HashCache.get(candidates.map((c) => c.file));
      const newHashes: [string, string][] = [];
      const analysed = await mapPool<typeof candidates[number], Analysed>(
        candidates,
        ANALYSIS_CONCURRENCY,
        async (c) => {
          // annulé : on rejette pour ne plus lancer d'analyse
          if (!alive()) throw new DOMException('Aborted', 'AbortError');
          const cacheKey = hashCacheKey(c.file);
          let hash = cached.get(cacheKey);
          let buf: ArrayBuffer | null = null;
          if (!hash) {
            buf = await c.file.arrayBuffer();
            hash = await sha256Hex(buf);
            newHashes.push([cacheKey, hash]);
          }
          // EXIF lu uniquement pour les images à envoyer, sur le buffer déjà chargé.
          const exif = remote.has(photoKey(c.filepath, hash)) ? null : await readExif(buf ?? c.file);
          return { ...c, hash, exif };
        },
        (n) => progress.push(n),
      );
      progress.flush();
      void HashCache.set(newHashes);
      if (!alive()) return;

      const { toUpload, toDelete, summary } = diffKeys(remoteKeys, analysed);
      if (toUpload.length === 0 && toDelete.length === 0) {
        window.alert(rootCount > 0
          ? i18n.t('layout:upload.rootIgnored', { count: rootCount })
          : i18n.t('layout:upload.noChange'));
        setState(IDLE);
        return;
      }
      pendingRef.current = {
        collectionId,
        toDelete,
        items: toUpload.map((c) => ({
          file: c.file,
          meta: {
            filepath: c.filepath,
            hash: c.hash,
            datetime: c.exif?.datetime ?? null,
            latitude: c.exif?.latitude ?? null,
            longitude: c.exif?.longitude ?? null,
          },
        })),
      };
      setState({ stage: 'confirm', current: 0, total: 0, collectionId, pending: { summary, rootCount } });
    } catch (e) {
      progress.cancel();
      if (!alive()) return;
      console.error('Analyse échouée', e);
      setState({
        ...IDLE, stage: 'error', collectionId,
        error: apiErrorMessage(e, i18n.t('layout:upload.error.preprocessing')),
      });
    }
  }

  /** Redimensionne un lot juste avant l'envoi (mémoire bornée à ~2 lots). Ne rejette jamais. */
  async function prepareBatch(items: UploadItem[]) {
    const resized = await mapPool(items, ANALYSIS_CONCURRENCY, async (it) => {
      try {
        return { file: await resizeImage(it.file), meta: it.meta };
      } catch (e) {
        clientErrorsRef.current.push({
          path: it.meta.filepath,
          message: e instanceof Error ? e.message : i18n.t('layout:upload.error.unreadable'),
        });
        return null;
      }
    });
    const ok = resized.filter((r): r is UploadItem => r !== null);
    return { images: ok.map((r) => r.file), metadata: ok.map((r) => r.meta) };
  }

  async function doUpload({ collectionId, items, toDelete }: PendingUpload) {
    const uploadId = crypto.randomUUID();
    const batches = chunk(items, BATCH_SIZE);
    const controller = new AbortController();
    const { signal } = controller;
    abortRef.current = controller;
    activeUploadRef.current = { uploadId, collectionId };
    finishedRef.current = false;
    clientErrorsRef.current = [];
    sendingRef.current = true;
    saveSession({ uploadId, collectionId, allSent: false });
    setState({
      stage: 'uploading', phase: 'sending', collectionId,
      current: 0, total: items.length,
      batches: { sent: 0, total: batches.length },
    });
    follow(uploadId);

    try {
      // Le lot suivant est redimensionné pendant l'envoi du lot courant.
      let next = batches.length > 0 ? prepareBatch(batches[0]) : null;
      for (let i = 0; i < batches.length; i++) {
        const batch = await next!;
        next = i + 1 < batches.length ? prepareBatch(batches[i + 1]) : null;
        if (finishedRef.current || signal.aborted) return;
        if (batch.images.length > 0) {
          await withRetry(
            () => Uploads.sendBatch(collectionId, uploadId, batch.images, batch.metadata, signal),
            { signal },
          );
        }
        const clientErrors = [...clientErrorsRef.current];
        setState((s) => s.stage !== 'uploading' ? s : {
          ...s, batches: { sent: i + 1, total: batches.length }, clientErrors,
        });
      }
      if (signal.aborted) return;
      await withRetry(() => Uploads.finalize(collectionId, uploadId, toDelete, signal), { signal });
      if (signal.aborted) return;
      saveSession({ uploadId, collectionId, allSent: true });
      sendingRef.current = false;
      setState((s) => (s.stage === 'uploading' ? { ...s, phase: 'processing' } : s));
    } catch (e) {
      // annulation : l'état est géré par cancelUpload
      if (signal.aborted || isAbortError(e)) return;
      console.error('Upload échoué', e);
      sendingRef.current = false;
      finishedRef.current = true;
      stopFollow();
      clearSession();
      setState((s) => ({
        ...s, stage: 'error',
        error: apiErrorMessage(e, i18n.t('layout:upload.error.sending')),
      }));
    }
  }

  const confirm = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    await doUpload(pending);
    // doUpload ne dépend que de refs et de setters stables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = useCallback(() => {
    pendingRef.current = null;
    collectionIdRef.current = null;
    setState(IDLE);
  }, []);

  const cancelUpload = useCallback(async () => {
    const active = activeUploadRef.current;
    if (!active) {
      // Analyse ou confirmation : rien n'a été envoyé, arrêt local.
      scanTokenRef.current++;
      finishCancelled(collectionIdRef.current, false);
      return;
    }
    const { uploadId, collectionId } = active;
    abortRef.current?.abort();
    sendingRef.current = false;
    setState((s) => ({ ...s, cancelling: true, cancelError: undefined }));
    const outcome = await cancelOnServer(collectionId, uploadId);
    if (outcome.kind === 'cancelled') {
      // Rollback asynchrone : on attend `cancelled` (WS/polling) avant le toast.
      if (outcome.status.status === 'cancelled') finishCancelled(collectionId, true);
      else { finishedRef.current = false; follow(uploadId); }
      return;
    }
    if (outcome.kind === 'tooLate') {
      saveSession({ uploadId, collectionId, allSent: true });
      setState((s) => ({
        ...s, cancelling: false, phase: 'processing', interrupted: false,
        cancelError: i18n.t(outcome.reason === 'finished'
          ? 'layout:upload.cancel.tooLateFinished'
          : 'layout:upload.cancel.tooLateFinalizing'),
      }));
    } else {
      console.error('Annulation impossible', outcome.error);
      // Envois interrompus : l'import reste incomplet côté serveur, l'annulation peut être relancée.
      setState((s) => ({
        ...s, cancelling: false, interrupted: s.phase === 'sending' ? true : s.interrupted,
        cancelError: apiErrorMessage(outcome.error, i18n.t('layout:upload.cancel.failed')),
      }));
    }
    finishedRef.current = false;
    follow(uploadId);
  }, [finishCancelled, follow]);

  const reset = useCallback(() => {
    stopFollow();
    clearSession();
    activeUploadRef.current = null;
    pendingRef.current = null;
    collectionIdRef.current = null;
    setState(IDLE);
  }, [stopFollow]);

  const busy = (state.stage === 'scanning' || state.stage === 'confirm' || state.stage === 'uploading')
    && !state.interrupted;

  return (
    <Ctx.Provider value={{ state, busy, pickFolder, confirm, cancel, cancelUpload, reset, dataVersion }}>
      {/* Input caché — monté une fois, dans le tree React, pour que l'event
          onChange soit fiable et que le picker s'ouvre dès le premier clic. */}
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        // @ts-expect-error - webkitdirectory n'est pas dans les types standards
        webkitdirectory=""
        directory=""
        onChange={onFileInputChange}
      />
      {children}
    </Ctx.Provider>
  );
}

export function useBackgroundUpload() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useBackgroundUpload doit être utilisé sous BackgroundUploadProvider');
  return ctx;
}
