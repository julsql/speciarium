import i18n from '../i18n';
import { cached, clearCache, peekCache } from '../lib/queryCache';

/** Erreur HTTP renvoyée par l'API : conserve le statut et le corps de la réponse. */
export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, payload: unknown) {
    super(`HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  if (!res.ok) {
    let payload: unknown;
    try { payload = await res.json(); } catch { payload = await res.text(); }
    throw new ApiError(res.status, payload);
  }
  // Toute écriture réussie peut rendre les lectures en cache périmées.
  if (init?.method && init.method !== 'GET') clearCache();
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Message d'erreur lisible renvoyé par l'API (`{ error, message }`). */
export function apiErrorMessage(e: unknown, fallback = i18n.t('common:error')): string {
  const payload = (e as { payload?: { message?: unknown; error?: unknown } })?.payload;
  if (payload && typeof payload.message === 'string') return payload.message;
  return fallback;
}

/** Code d'erreur métier renvoyé par l'API (`payload.error`), s'il existe. */
export function apiErrorCode(e: unknown): string | undefined {
  const payload = (e as { payload?: { error?: unknown } })?.payload;
  return payload && typeof payload.error === 'string' ? payload.error : undefined;
}

type QueryParams = Record<string, unknown> | object;

function withQuery(url: string, params?: QueryParams): string {
  if (!params) return url;
  const qs = new URLSearchParams(
    Object.entries(params as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)])
      .sort(([a], [b]) => a.localeCompare(b)),
  ).toString();
  return qs ? `${url}?${qs}` : url;
}

export const api = {
  get: <T>(url: string, params?: QueryParams) => request<T>(withQuery(url, params)),
  /** Lecture mise en cache pour la durée de la page (cf. lib/queryCache). */
  getCached: <T>(url: string, params?: QueryParams) => {
    const full = withQuery(url, params);
    return cached<T>(full, () => request<T>(full));
  },
  /** Donnée déjà en cache pour cette requête, sans appel réseau. */
  peek: <T>(url: string, params?: QueryParams) => peekCache<T>(withQuery(url, params)),
  post: <T>(url: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(url, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined, signal }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T = void>(url: string, body?: unknown) =>
    request<T>(url, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),
  del: <T = void>(url: string) => request<T>(url, { method: 'DELETE' }),
  postForm: <T>(url: string, form: FormData) =>
    fetch(url, { method: 'POST', credentials: 'include', body: form }).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      clearCache();
      return r.status === 204 ? (undefined as T) : (r.json() as Promise<T>);
    }),
};
