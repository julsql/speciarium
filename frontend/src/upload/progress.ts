import { isTerminal, Uploads, type UploadStatus } from '../api/uploads';

export const POLL_INTERVAL_MS = 3000;

export interface FollowOptions {
  /** Fabrique WebSocket (injectable pour les tests). */
  createSocket?: (url: string) => WebSocket;
  fetchStatus?: (uploadId: string) => Promise<UploadStatus>;
  pollMs?: number;
  onError?: (e: unknown) => void;
}

export function progressSocketUrl(uploadId: string, loc: Pick<Location, 'protocol' | 'host'> = window.location) {
  const proto = loc.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${loc.host}/ws/progress/${encodeURIComponent(uploadId)}`;
}

/**
 * Suit le statut d'un upload : WebSocket (même origine) puis, tant qu'il est
 * fermé, repli par polling HTTP toutes les 3 s. S’arrête au statut done/failed/cancelled.
 * Renvoie une fonction d'arrêt.
 */
export function followStatus(
  uploadId: string,
  onStatus: (s: UploadStatus) => void,
  opts: FollowOptions = {},
): () => void {
  const {
    createSocket = (url) => new WebSocket(url),
    fetchStatus = Uploads.status,
    pollMs = POLL_INTERVAL_MS,
    onError,
  } = opts;
  let stopped = false;
  let ws: WebSocket | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  function emit(s: UploadStatus) {
    if (stopped) return;
    onStatus(s);
    if (isTerminal(s.status)) stop();
  }

  async function pollOnce() {
    try { emit(await fetchStatus(uploadId)); } catch (e) { onError?.(e); }
  }

  function schedulePoll() {
    if (stopped || pollTimer) return;
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      await pollOnce();
      if (!stopped && (!ws || ws.readyState !== 1 /* OPEN */)) schedulePoll();
    }, pollMs);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      try { ws.close(); } catch { /* ignore */ }
    }
  }

  try {
    ws = createSocket(progressSocketUrl(uploadId));
    // Rattrapage : l'upload a pu avancer avant l'ouverture du socket.
    ws.onopen = () => { void pollOnce(); };
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data));
        if (data && data.type === 'status') {
          const { type: _type, ...status } = data;
          emit(status as UploadStatus);
        }
      } catch { /* message non JSON : ignoré */ }
    };
    ws.onclose = () => schedulePoll();
    ws.onerror = () => schedulePoll();
  } catch (e) {
    onError?.(e);
    ws = null;
    void pollOnce();
    schedulePoll();
  }

  return stop;
}
