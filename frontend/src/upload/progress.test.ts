import type { UploadStatus } from '../api/uploads';
import { followStatus, progressSocketUrl } from './progress';

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(public url: string) {}
  open() { this.readyState = 1; this.onopen?.(); }
  send(data: object) { this.onmessage?.({ data: JSON.stringify(data) }); }
  drop() { this.readyState = 3; this.onclose?.(); }
  close() { this.closed = true; this.readyState = 3; }
}

const status = (s: Partial<UploadStatus>): UploadStatus => ({
  uploadId: 'u', collectionId: 1, status: 'running', total: 10, processed: 0,
  added: 0, changed: 0, deleted: 0, failed: 0, errors: [], ...s,
});

describe('followStatus', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(fetchStatus = vi.fn().mockResolvedValue(status({}))) {
    let socket!: FakeSocket;
    const onStatus = vi.fn();
    const stop = followStatus('u', onStatus, {
      createSocket: (url) => { socket = new FakeSocket(url); return socket as unknown as WebSocket; },
      fetchStatus,
    });
    return { socket, onStatus, stop, fetchStatus };
  }

  it('construit l’URL même origine', () => {
    expect(progressSocketUrl('abc', { protocol: 'https:', host: 'x.fr' })).toBe('wss://x.fr/ws/progress/abc');
    expect(progressSocketUrl('abc', { protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws/progress/abc');
  });

  it('relaie les messages de statut et s’arrête à done', async () => {
    const { socket, onStatus, fetchStatus } = setup();
    socket.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchStatus).toHaveBeenCalledTimes(1); // rattrapage à l'ouverture
    socket.send({ type: 'status', ...status({ processed: 4 }) });
    socket.send({ type: 'autre' });
    socket.send({ type: 'status', ...status({ status: 'done', processed: 10 }) });
    expect(onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'done', processed: 10 }));
    expect(onStatus.mock.calls.at(-1)![0]).not.toHaveProperty('type');
    expect(socket.closed).toBe(true);
  });

  it('bascule sur le polling toutes les 3 s quand le WebSocket est fermé', async () => {
    const fetchStatus = vi.fn()
      .mockResolvedValueOnce(status({ processed: 5 }))
      .mockRejectedValueOnce(new TypeError('réseau'))
      .mockResolvedValueOnce(status({ status: 'failed' }));
    const { socket, onStatus } = setup(fetchStatus);
    socket.drop();
    await vi.advanceTimersByTimeAsync(2999);
    expect(fetchStatus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ processed: 5 }));
    await vi.advanceTimersByTimeAsync(6000);
    expect(onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed' }));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchStatus).toHaveBeenCalledTimes(3);
  });

  it('stop coupe socket et polling', async () => {
    const { socket, stop, fetchStatus } = setup();
    socket.drop();
    stop();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchStatus).not.toHaveBeenCalled();
  });
});
