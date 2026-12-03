import { DEFAULT_COLUMNS, defaultColumns, loadColumns, saveColumns } from './columns';

const visibleKeys = (c: Record<string, boolean>) => Object.keys(c).filter((k) => c[k]);

describe('colonnes visibles', () => {
  beforeEach(() => localStorage.clear());

  it('défaut : photo, noms, ordre, continent, pays, année, dates, commentaires', () => {
    expect(visibleKeys(DEFAULT_COLUMNS)).toEqual(
      ['photo', 'latin', 'french', 'order', 'continent', 'country', 'year', 'date', 'comments']);
    expect(loadColumns('alice')).toEqual(DEFAULT_COLUMNS);
  });

  it('ludo : ses colonnes habituelles + embranchement', () => {
    expect(visibleKeys(defaultColumns('ludo'))).toEqual(['photo', 'latin', 'french', 'phylum',
      'class', 'order', 'family', 'continent', 'country', 'year', 'date', 'n']);
  });

  it('ludo reprend ses anciens choix (v4) avec l’embranchement en plus', () => {
    localStorage.setItem('speciarium:visibleColumns:v4', JSON.stringify({ region: true, family: false }));
    const c = loadColumns('ludo');
    expect(c.region).toBe(true);
    expect(c.family).toBe(false);
    expect(c.phylum).toBe(true);
  });

  it('les anciens choix v4 ne s’appliquent pas aux autres (nouveaux défauts)', () => {
    localStorage.setItem('speciarium:visibleColumns:v4', JSON.stringify({ class: true }));
    expect(loadColumns('alice').class).toBe(false);
  });

  it('seuls les écarts aux défauts sont conservés, par utilisateur', () => {
    saveColumns('alice', { ...DEFAULT_COLUMNS, region: true });
    expect(JSON.parse(localStorage.getItem('speciarium:visibleColumns:v5:alice')!)).toEqual({ region: true });
    expect(loadColumns('alice').region).toBe(true);
    expect(loadColumns('bob').region).toBe(false);
  });
});
