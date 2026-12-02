import { ApiError, apiErrorCode } from '../api/client';
import { isPastCancel, Uploads, type UploadStatus, type UploadStatusValue } from '../api/uploads';
import { withRetry } from './retry';
import { clearSession } from './session';

export type CancelOutcome =
  | { kind: 'cancelled'; status: UploadStatus }
  | { kind: 'tooLate'; reason: 'finalizing' | 'finished' }
  | { kind: 'error'; error: unknown };

export interface CancelDeps {
  cancel?: (collectionId: number, uploadId: string) => Promise<UploadStatus>;
  retry?: <T>(fn: () => Promise<T>) => Promise<T>;
  clear?: () => void;
}

/**
 * Demande l'annulation au serveur (avec retry). Accepté → session locale effacée.
 * 409 `upload_finalizing` / `upload_finished` → trop tard, l'import continue.
 */
export async function cancelOnServer(
  collectionId: number, uploadId: string, deps: CancelDeps = {},
): Promise<CancelOutcome> {
  const { cancel = Uploads.cancel, retry = withRetry, clear = clearSession } = deps;
  try {
    const status = await retry(() => cancel(collectionId, uploadId));
    clear();
    return { kind: 'cancelled', status };
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      const code = apiErrorCode(e);
      if (code === 'upload_finalizing') return { kind: 'tooLate', reason: 'finalizing' };
      if (code === 'upload_finished') return { kind: 'tooLate', reason: 'finished' };
    }
    return { kind: 'error', error: e };
  }
}

export interface CancellableState {
  stage: string;
  status?: { status: UploadStatusValue; processed: number; total: number };
  cancelling?: boolean;
}

/**
 * Bouton « Annuler l'import » : analyse, confirmation, envoi et traitement serveur,
 * jusqu'à ce que la finalisation s'applique (statut `finalizing` et toutes les images
 * traitées) ou que l'import soit terminé.
 */
export function canCancel(state: CancellableState): boolean {
  if (state.cancelling) return false;
  if (state.stage === 'scanning' || state.stage === 'confirm') return true;
  if (state.stage !== 'uploading') return false;
  const s = state.status;
  if (!s) return true;
  if (s.status === 'cancelling' || s.status === 'cancelled') return false;
  if (s.status === 'finalizing') return s.processed < s.total;
  return !isPastCancel(s.status);
}
