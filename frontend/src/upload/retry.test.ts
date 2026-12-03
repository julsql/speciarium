import { ApiError } from '../api/client';
import { isRetryable, withRetry } from './retry';

describe('isRetryable', () => {
  it('retente réseau, 5xx et 429', () => {
    expect(isRetryable(new TypeError('Failed to fetch'))).toBe(true);
    expect(isRetryable(new ApiError(503, null))).toBe(true);
    expect(isRetryable(new ApiError(429, null))).toBe(true);
  });
  it('considère les autres 4xx comme définitifs', () => {
    expect(isRetryable(new ApiError(400, null))).toBe(false);
    expect(isRetryable(new ApiError(413, null))).toBe(false);
    expect(isRetryable(new Error('autre'))).toBe(false);
  });
});

describe('withRetry', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('réessaie avec un backoff 1s / 3s / 9s puis réussit', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new ApiError(500, null))
      .mockRejectedValueOnce(new TypeError('réseau'))
      .mockRejectedValueOnce(new ApiError(429, null))
      .mockResolvedValue('ok');
    const p = withRetry(fn);
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000);
    expect(fn).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(9000);
    await expect(p).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('abandonne après le dernier essai', async () => {
    const err = new ApiError(502, null);
    const fn = vi.fn().mockRejectedValue(err);
    const p = withRetry(fn);
    const assertion = expect(p).rejects.toBe(err);
    // 1 + 3 + 9 + 20 s : assez pour la passation de la file lors d'un déploiement
    await vi.advanceTimersByTimeAsync(33_000);
    await assertion;
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('ne retente pas une erreur 4xx', async () => {
    const err = new ApiError(400, { message: 'invalide' });
    const fn = vi.fn().mockRejectedValue(err);
    await expect(withRetry(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('withRetry annulable', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('arrête les essais dès l’annulation pendant l’attente', async () => {
    const controller = new AbortController();
    const fn = vi.fn().mockRejectedValue(new ApiError(503, null));
    const p = withRetry(fn, { signal: controller.signal });
    const assertion = expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    controller.abort();
    await assertion;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('ne lance rien si déjà annulé', async () => {
    const controller = new AbortController();
    controller.abort();
    const fn = vi.fn().mockResolvedValue('ok');
    await expect(withRetry(fn, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('ne retente pas une requête interrompue par l’annulation', async () => {
    const controller = new AbortController();
    const fn = vi.fn().mockImplementation(() => {
      controller.abort();
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    await expect(withRetry(fn, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('considère AbortError comme définitive', () => {
    expect(isRetryable(new DOMException('Aborted', 'AbortError'))).toBe(false);
  });
});
