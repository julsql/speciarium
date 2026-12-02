import { openKvStore, type KvStore } from '../lib/kvStore';

export interface HashableFile {
  webkitRelativePath: string;
  size: number;
  lastModified: number;
}

/** Clé de cache : un fichier inchangé (chemin, taille, date) garde son sha256. */
export function hashCacheKey(f: HashableFile): string {
  return `${f.webkitRelativePath.normalize('NFC')}|${f.size}|${f.lastModified}`;
}

let store: KvStore<string> | null = null;
function getStore(): KvStore<string> {
  if (!store) store = openKvStore<string>('speciarium-hashes', 'sha256');
  return store;
}

export const HashCache = {
  get: (files: HashableFile[]) => getStore().getMany(files.map(hashCacheKey)),
  set: (entries: Iterable<[string, string]>) => getStore().setMany(entries),
};
