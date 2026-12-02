import { api, ApiError } from './client';
import type { FileMeta } from '../upload/plan';

export type UploadStatusValue = 'running' | 'finalizing' | 'done' | 'failed' | 'cancelling' | 'cancelled';

export interface UploadErrorItem { path: string; message: string }

export interface UploadStatus {
  uploadId: string;
  collectionId: number;
  status: UploadStatusValue;
  /** Images acceptées en file. */
  total: number;
  /** Réussites + échecs. */
  processed: number;
  added: number;
  changed: number;
  deleted: number;
  failed: number;
  errors: UploadErrorItem[];
}

export interface BatchAccepted { uploadId: string; accepted: number; skipped: number }

export const isTerminal = (s: UploadStatusValue) => s === 'done' || s === 'failed' || s === 'cancelled';

/** Finalisation commencée (ou terminée) : l'import ne peut plus être annulé. */
export const isPastCancel = (s: UploadStatusValue | undefined) =>
  s === 'finalizing' || s === 'done' || s === 'failed';

export const Uploads = {
  /** Envoie un lot (202). Lève ApiError (statut HTTP) ou TypeError (réseau). */
  async sendBatch(
    collectionId: number, uploadId: string, images: File[], metadata: FileMeta[], signal?: AbortSignal,
  ) {
    const form = new FormData();
    form.append('upload_id', uploadId);
    form.append('metadata', JSON.stringify(metadata));
    images.forEach((f) => form.append('images', f));
    const res = await fetch(`/api/upload-images/${collectionId}`, {
      method: 'POST', credentials: 'include', body: form, signal,
    });
    if (!res.ok) {
      let payload: unknown;
      try { payload = await res.json(); } catch { payload = undefined; }
      throw new ApiError(res.status, payload);
    }
    return (await res.json()) as BatchAccepted;
  },
  finalize: (collectionId: number, uploadId: string, imageToDelete: string[], signal?: AbortSignal) =>
    api.post<unknown>(`/api/upload-images/${collectionId}/finalize`, {
      upload_id: uploadId, imageToDelete,
    }, signal),
  /** Annule l'import avant finalisation (rollback serveur). 409 `upload_finalizing`/`upload_finished` si trop tard. */
  cancel: (collectionId: number, uploadId: string) =>
    api.post<UploadStatus>(`/api/upload-images/${collectionId}/cancel`, { upload_id: uploadId }),
  status: (uploadId: string) =>
    api.get<UploadStatus>(`/api/upload-images/status/${encodeURIComponent(uploadId)}`),
};
