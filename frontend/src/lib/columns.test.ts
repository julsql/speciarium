import { DEFAULT_COLUMNS, columnChoices, columnsFor } from './columns';

const visibleKeys = (c: Record<string, boolean>) => Object.keys(c).filter((k) => c[k]);

describe('colonnes visibles', () => {
  it('défaut : photo, noms, ordre, continent, pays, année, dates, commentaires', () => {
    expect(visibleKeys(DEFAULT_COLUMNS)).toEqual(
      ['photo', 'latin', 'french', 'order', 'continent', 'country', 'year', 'date', 'comments']);
    expect(columnsFor(undefined)).toEqual(DEFAULT_COLUMNS);
  });

  it('choix enregistrés appliqués sur les défauts, clés inconnues ignorées', () => {
    const c = columnsFor({ phylum: true, comments: false, bidon: true } as Record<string, boolean>);
    expect(c.phylum).toBe(true);
    expect(c.comments).toBe(false);
    expect('bidon' in c).toBe(false);
  });

  it('enregistre l’état complet de toutes les colonnes', () => {
    const saved = columnChoices({ ...DEFAULT_COLUMNS, region: true, year: false });
    expect(Object.keys(saved)).toHaveLength(Object.keys(DEFAULT_COLUMNS).length);
    expect(saved).toMatchObject({ photo: true, region: true, year: false, kingdom: false });
    expect(columnsFor(saved)).toEqual({ ...DEFAULT_COLUMNS, region: true, year: false });
  });
});
