import { photoFilterKey, photoQueryFromParams } from './photoFilters';

describe('photoQueryFromParams', () => {
  it('transmet la recherche texte et les noms (bug : ignorés sur photos et carte)', () => {
    const q = photoQueryFromParams(new URLSearchParams('search=ecureuil&latin_name=Sciurus&french_name=Merle'));
    expect(q).toEqual({ search: 'ecureuil', latin_name: 'Sciurus', french_name: 'Merle' });
  });

  it('année « non renseignée » transmise telle quelle', () => {
    expect(photoQueryFromParams(new URLSearchParams('year=__empty__&phylum=__empty__')))
      .toEqual({ year: '__empty__', phylum: '__empty__' });
  });

  it('transmet le filtre embranchement', () => {
    expect(photoQueryFromParams(new URLSearchParams('phylum=Chordata'))).toEqual({ phylum: 'Chordata' });
  });

  it('convertit année et espèce, ignore les valeurs vides', () => {
    const q = photoQueryFromParams(new URLSearchParams('year=2024&species_id=12&country=&search=%20%20'));
    expect(q).toEqual({ year: 2024, species_id: 12 });
  });

  it('la clé change avec la recherche, pas avec les paramètres hors filtres', () => {
    const a = photoFilterKey(new URLSearchParams('search=a&sort=family'));
    expect(photoFilterKey(new URLSearchParams('search=a'))).toBe(a);
    expect(photoFilterKey(new URLSearchParams('search=b'))).not.toBe(a);
  });
});
