import { ApiError } from '../api/client';

// Le dernier palier couvre la passation de la file d'upload lors d'un déploiement (503).
export const RETRY_DELAYS_MS = [1000, 3000, 9000, 20000] as const;

/** Erreur réseau (fetch rejeté), 5xx ou 429 : on retente. Les autres 4xx sont définitives. */
export function isRetryable(e: unknown): boolean {
  if (e instanceof ApiError) return e.status >= 500 || e.status === 429;
  if (isAbortError(e)) return false;
  return e instanceof TypeError;
}

export interface RetryOptions {
  delays?: readonly number[];
  shouldRetry?: (e: unknown) => boolean;
  onRetry?: (attempt: number, delayMs: number, e: unknown) => void;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Annulation : plus aucun essai, l'attente en cours est interrompue (rejet AbortError). */
  signal?: AbortSignal;
}

export const abortError = () => new DOMException('Aborted', 'AbortError');

export const isAbortError = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Attente interruptible par `signal`. */
export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const onAbort = () => { clearTimeout(timer); reject(abortError()); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Exécute `fn` ; en cas d'erreur retentable, attend `delays[i]` puis réessaie (sauf annulation). */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const { delays = RETRY_DELAYS_MS, shouldRetry = isRetryable, onRetry, sleep = abortableSleep, signal } = opts;
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw abortError();
    try {
      return await fn();
    } catch (e) {
      if (signal?.aborted) throw abortError();
      if (attempt >= delays.length || !shouldRetry(e)) throw e;
      onRetry?.(attempt + 1, delays[attempt], e);
      await sleep(delays[attempt], signal);
    }
  }
}
