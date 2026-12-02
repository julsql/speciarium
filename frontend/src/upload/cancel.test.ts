import { ApiError } from '../api/client';
import type { UploadStatus } from '../api/uploads';
import { cancelOnServer, canCancel } from './cancel';
import { loadSession, saveSession } from './session';

const status = (s: Partial<UploadStatus> = {}): UploadStatus => ({
  uploadId: 'u', collectionId: 3, status: 'cancelling', total: 10, processed: 4,
  added: 0, changed: 0, deleted: 0, failed: 0, errors: [], ...s,
});
const noRetry = <T,>(fn: () => Promise<T>) => fn();

describe('cancelOnServer', () => {
  beforeEach(() => localStorage.clear());

  it('annule côté serveur et efface la session locale', async () => {
    saveSession({ uploadId: 'u', collectionId: 3, allSent: false });
    const cancel = vi.fn().mockResolvedValue(status());
    const outcome = await cancelOnServer(3, 'u', { cancel, retry: noRetry });
    expect(cancel).toHaveBeenCalledWith(3, 'u');
    expect(outcome).toEqual({ kind: 'cancelled', status: status() });
    expect(loadSession()).toBeNull();
  });

  it('signale qu’il est trop tard (finalisation ou import terminé) sans effacer la session', async () => {
    saveSession({ uploadId: 'u', collectionId: 3, allSent: true });
    const finalizing = vi.fn().mockRejectedValue(new ApiError(409, { error: 'upload_finalizing' }));
    expect(await cancelOnServer(3, 'u', { cancel: finalizing, retry: noRetry }))
      .toEqual({ kind: 'tooLate', reason: 'finalizing' });
    const finished = vi.fn().mockRejectedValue(new ApiError(409, { error: 'upload_finished' }));
    expect(await cancelOnServer(3, 'u', { cancel: finished, retry: noRetry }))
      .toEqual({ kind: 'tooLate', reason: 'finished' });
    expect(loadSession()).not.toBeNull();
  });

  it('remonte les autres erreurs', async () => {
    const err = new TypeError('réseau');
    const outcome = await cancelOnServer(3, 'u', { cancel: vi.fn().mockRejectedValue(err), retry: noRetry });
    expect(outcome).toEqual({ kind: 'error', error: err });
  });

  it('retente l’annulation via retry', async () => {
    const cancel = vi.fn()
      .mockRejectedValueOnce(new ApiError(503, null))
      .mockResolvedValue(status({ status: 'cancelled' }));
    const retry = async <T,>(fn: () => Promise<T>) => {
      try { return await fn(); } catch { return fn(); }
    };
    const outcome = await cancelOnServer(3, 'u', { cancel, retry });
    expect(outcome.kind).toBe('cancelled');
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});

describe('canCancel', () => {
  it('propose l’annulation pendant l’analyse, la confirmation et l’envoi', () => {
    expect(canCancel({ stage: 'scanning' })).toBe(true);
    expect(canCancel({ stage: 'confirm' })).toBe(true);
    expect(canCancel({ stage: 'uploading' })).toBe(true);
    expect(canCancel({ stage: 'uploading', status: status({ status: 'running' }) })).toBe(true);
  });

  it('reste possible tant que la finalisation attend la fin du traitement', () => {
    expect(canCancel({ stage: 'uploading', status: status({ status: 'finalizing', processed: 4 }) })).toBe(true);
    expect(canCancel({ stage: 'uploading', status: status({ status: 'finalizing', processed: 10 }) })).toBe(false);
  });

  it('n’est plus proposée une fois terminé, annulé ou en cours d’annulation', () => {
    expect(canCancel({ stage: 'done' })).toBe(false);
    expect(canCancel({ stage: 'idle' })).toBe(false);
    expect(canCancel({ stage: 'uploading', status: status({ status: 'done' }) })).toBe(false);
    expect(canCancel({ stage: 'uploading', status: status({ status: 'cancelling' }) })).toBe(false);
    expect(canCancel({ stage: 'uploading', cancelling: true })).toBe(false);
  });
});
