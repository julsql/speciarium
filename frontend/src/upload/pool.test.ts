import { mapPool } from './pool';

describe('mapPool', () => {
  it('respecte la limite de concurrence et conserve l’ordre', async () => {
    let running = 0;
    let max = 0;
    const res = await mapPool([5, 1, 4, 2, 3, 0], 3, async (n) => {
      running++;
      max = Math.max(max, running);
      await new Promise((r) => setTimeout(r, n));
      running--;
      return n * 10;
    });
    expect(res).toEqual([50, 10, 40, 20, 30, 0]);
    expect(max).toBe(3);
  });

  it('signale la progression', async () => {
    const progress: number[] = [];
    await mapPool([1, 2, 3], 2, async (n) => n, (d) => progress.push(d));
    expect(progress).toEqual([1, 2, 3]);
  });

  it('rejette à la première erreur sans lancer de nouvelle tâche', async () => {
    const seen: number[] = [];
    await expect(mapPool([1, 2, 3, 4], 1, async (n) => {
      seen.push(n);
      if (n === 2) throw new Error('boom');
      return n;
    })).rejects.toThrow('boom');
    expect(seen).toEqual([1, 2]);
  });

  it('gère une liste vide', async () => {
    await expect(mapPool([], 4, async () => 1)).resolves.toEqual([]);
  });
});
