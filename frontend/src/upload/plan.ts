/**
 * Logique pure de l'import : filtrage des fichiers du dossier, diff avec les
 * clés distantes (`chemin:sha256`) et découpage en lots. Mêmes règles que Django.
 */

export const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] as const;
export const BATCH_SIZE = 25;

/** Métadonnées envoyées au serveur, alignées sur le champ `images`. */
export interface FileMeta {
  filepath: string;
  hash: string;
  datetime: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface PickedFile {
  name: string;
  webkitRelativePath: string;
}

export interface Candidate<F extends PickedFile = PickedFile> {
  file: F;
  /** Chemin relatif sans le dossier racine, normalisé NFC (`Pays/[Région/]Nom id.ext`). */
  filepath: string;
}

export interface Selection<F extends PickedFile = PickedFile> {
  candidates: Candidate<F>[];
  /** Images valides placées directement à la racine (ignorées, sous-dossier requis). */
  rootCount: number;
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export function isSupportedImage(name: string): boolean {
  return !name.startsWith('.')
    && (SUPPORTED_EXTENSIONS as readonly string[]).includes(extensionOf(name));
}

/** Garde les images supportées et non cachées ; compte celles posées à la racine. */
export function selectFiles<F extends PickedFile>(files: Iterable<F>): Selection<F> {
  const candidates: Candidate<F>[] = [];
  let rootCount = 0;
  for (const file of files) {
    if (!isSupportedImage(file.name)) continue;
    const parts = file.webkitRelativePath.normalize('NFC').split('/');
    if (parts.length < 3) { rootCount++; continue; }
    candidates.push({ file, filepath: parts.slice(1).join('/') });
  }
  return { candidates, rootCount };
}

export function photoKey(filepath: string, hash: string): string {
  return `${filepath}:${hash}`.normalize('NFC');
}

function hashOfKey(key: string): string {
  return key.slice(key.lastIndexOf(':') + 1);
}

export interface HashedCandidate<F extends PickedFile = PickedFile> extends Candidate<F> {
  hash: string;
}

export interface Summary { added: number; changed: number; removed: number }

export interface Diff<C extends HashedCandidate = HashedCandidate> {
  toUpload: C[];
  toDelete: string[];
  summary: Summary;
}

/**
 * Compare les fichiers locaux aux clés distantes (lues AVANT suppressions).
 * Renommage ou contenu déjà connu sous une autre clé = modifié.
 */
export function diffKeys<C extends HashedCandidate>(remoteKeys: string[], local: C[]): Diff<C> {
  const remote = new Set(remoteKeys.map((k) => k.normalize('NFC')));
  const remoteHashes = new Set(remoteKeys.map(hashOfKey));
  const localKeys = new Set<string>();
  const toUpload: C[] = [];
  for (const c of local) {
    const key = photoKey(c.filepath, c.hash);
    localKeys.add(key);
    if (!remote.has(key)) toUpload.push(c);
  }
  const toDelete = remoteKeys.filter((k) => !localKeys.has(k.normalize('NFC')));
  const uploadHashes = new Set(toUpload.map((c) => c.hash));
  const removed = toDelete.filter((k) => !uploadHashes.has(hashOfKey(k))).length;
  const changed = toUpload.filter((c) => remoteHashes.has(c.hash)).length;
  return { toUpload, toDelete, summary: { added: toUpload.length - changed, changed, removed } };
}

export function chunk<T>(items: readonly T[], size = BATCH_SIZE): T[][] {
  if (size <= 0) throw new Error('size must be > 0');
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
