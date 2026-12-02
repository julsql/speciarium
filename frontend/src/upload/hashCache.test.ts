import { HashCache, hashCacheKey } from './hashCache';

describe('HashCache', () => {
  it('construit la clé chemin|taille|date (NFC)', () => {
    expect(hashCacheKey({ webkitRelativePath: 'R/Réunion/a.jpg', size: 12, lastModified: 34 }))
      .toBe('R/Réunion/a.jpg|12|34');
  });

  it('dégrade sans IndexedDB : lecture vide, écriture ignorée', async () => {
    expect(typeof indexedDB).toBe('undefined');
    const f = { webkitRelativePath: 'R/F/a.jpg', size: 1, lastModified: 2 };
    await expect(HashCache.set([[hashCacheKey(f), 'abc']])).resolves.toBeUndefined();
    await expect(HashCache.get([f])).resolves.toEqual(new Map());
  });
});
