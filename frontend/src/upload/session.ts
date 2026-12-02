/** Mémorise l'upload en cours pour le retrouver après un rechargement. */
export interface UploadSession {
  uploadId: string;
  collectionId: number;
  /** true une fois tous les lots envoyés et le finalize accepté. */
  allSent: boolean;
}

export const SESSION_KEY = 'speciarium.upload';

function storage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function saveSession(s: UploadSession): void {
  try { storage()?.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* quota / mode privé */ }
}

export function loadSession(): UploadSession | null {
  try {
    const raw = storage()?.getItem(SESSION_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<UploadSession>;
    if (typeof v.uploadId !== 'string' || typeof v.collectionId !== 'number') return null;
    return { uploadId: v.uploadId, collectionId: v.collectionId, allSent: v.allSent === true };
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try { storage()?.removeItem(SESSION_KEY); } catch { /* ignore */ }
}
