import { cached, clearCache, peekCache, writeCache } from './queryCache';

beforeEach(() => clearCache());

describe('queryCache', () => {
  it('ne recharge pas une donnée déjà lue', async () => {
    const load = vi.fn().mockResolvedValue([1, 2]);
    expect(await cached('k', load)).toEqual([1, 2]);
    expect(await cached('k', load)).toEqual([1, 2]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('vidé par clearCache (écriture) : rechargé ensuite', async () => {
    const load = vi.fn().mockResolvedValue('v');
    await cached('k', load);
    clearCache();
    expect(peekCache('k')).toBeUndefined();
    await cached('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('les erreurs ne sont pas mises en cache', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
    await expect(cached('k', load)).rejects.toThrow('x');
    expect(await cached('k', load)).toBe('ok');
  });

  it('taille bornée : les plus anciennes entrées partent', () => {
    for (let i = 0; i < 45; i++) writeCache(`k${i}`, i);
    expect(peekCache('k0')).toBeUndefined();
    expect(peekCache('k44')).toBe(44);
  });
});
