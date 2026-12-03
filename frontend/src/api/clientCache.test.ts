import { api } from './client';
import { clearCache } from '../lib/queryCache';

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => clearCache());

describe('api.getCached', () => {
  it('une seule requête pour les mêmes paramètres, quel que soit leur ordre', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => json({ n: 1 }));
    await api.getCached('/api/photos', { all: true, year: 2024 });
    await api.getCached('/api/photos', { year: 2024, all: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(api.peek('/api/photos', { all: true, year: 2024 })).toEqual({ n: 1 });
    fetchMock.mockRestore();
  });

  it('une écriture vide le cache', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => json({}));
    await api.getCached('/api/species', { page: 1 });
    await api.put('/api/photos/1/pin');
    expect(api.peek('/api/species', { page: 1 })).toBeUndefined();
    fetchMock.mockRestore();
  });
});
