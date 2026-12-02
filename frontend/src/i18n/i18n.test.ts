import i18n from './index';

describe('i18n', () => {
  it('pluriel français : 0 et 1 au singulier', () => {
    expect(i18n.t('count.photo', { count: 0 })).toBe('0 photo');
    expect(i18n.t('count.photo', { count: 1 })).toBe('1 photo');
    expect(i18n.t('count.photo', { count: 2 })).toBe('2 photos');
    expect(i18n.t('count.place', { count: 3 })).toBe('3 lieux');
  });

  it('catégorie « many » (millions) : « de »', () => {
    expect(i18n.t('count.photo', { count: 1_000_000 })).toBe('1000000 de photos');
    expect(i18n.t('count.species', { count: 2_000_000 })).toBe("2000000 d'espèces");
  });

  it('chaque clé plurielle a ses formes _one et _other', () => {
    const walk = (obj: Record<string, unknown>, path: string[] = []): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v ? walk(v as Record<string, unknown>, [...path, k]) : [[...path, k].join('.')]);
    for (const [ns, bundle] of Object.entries(i18n.options.resources!.fr)) {
      const keys = walk(bundle as Record<string, unknown>);
      for (const k of keys.filter((x) => x.endsWith('_one'))) {
        expect(keys, `${ns}:${k}`).toContain(k.replace(/_one$/, '_other'));
        expect(keys, `${ns}:${k}`).toContain(k.replace(/_one$/, '_many'));
      }
    }
  });
});
