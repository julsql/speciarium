import { fetchAllPages } from './fetchAll';

function fakeApi(total: number, cap: number) {
  const calls: number[] = [];
  const fetchPage = async (page: number, perPage: number) => {
    calls.push(page);
    const size = Math.min(perPage, cap);
    const start = (page - 1) * size;
    const items = Array.from({ length: Math.max(0, Math.min(size, total - start)) }, (_, i) => start + i);
    return { items, total, page, per_page: size };
  };
  return { fetchPage, calls };
}

describe('fetchAllPages', () => {
  it('charge toutes les pages, dans l’ordre (913 photos, pages de 500)', async () => {
    const { fetchPage, calls } = fakeApi(913, 500);
    const items = await fetchAllPages(fetchPage, 500);
    expect(items).toHaveLength(913);
    expect(items[0]).toBe(0);
    expect(items[912]).toBe(912);
    expect(calls.sort()).toEqual([1, 2]);
  });

  it('suit la taille de page réellement appliquée par l’API', async () => {
    const { fetchPage } = fakeApi(645, 200);
    expect(await fetchAllPages(fetchPage, 1000)).toHaveLength(645);
  });

  it('une seule requête quand tout tient dans la 1re page', async () => {
    const { fetchPage, calls } = fakeApi(10, 500);
    expect(await fetchAllPages(fetchPage, 500)).toHaveLength(10);
    expect(calls).toEqual([1]);
  });
});
