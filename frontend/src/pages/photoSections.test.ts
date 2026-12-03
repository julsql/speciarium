import { groupPhotos } from './photoSections';
import type { PhotoDto } from '../types/api';

const photo = (id: number, year: number | null, extra: Partial<PhotoDto> = {}) =>
  ({ id, year, latinName: 'Sp', country: 'France', ...extra }) as unknown as PhotoDto;

describe('groupPhotos', () => {
  it('par année : la plus récente en premier, sans année à la fin', () => {
    const items = [photo(1, 2019), photo(2, null), photo(3, 2026), photo(4, 2021), photo(5, 2026)];
    const sections = groupPhotos(items, 'year', 'Année inconnue');
    expect(sections.map(([k]) => k)).toEqual(['2026', '2021', '2019', 'Année inconnue']);
    expect(sections[0][1].map((p) => p.id)).toEqual([3, 5]);
  });

  it('par espèce : ordre alphabétique du nom latin', () => {
    const items = [
      photo(1, 2020, { latinName: 'Turdus merula' }),
      photo(2, 2021, { latinName: 'Erithacus rubecula' }),
      photo(3, 2022, { latinName: 'turdus philomelos' }),
    ];
    expect(groupPhotos(items, 'species', '?').map(([k]) => k))
      .toEqual(['Erithacus rubecula', 'Turdus merula', 'turdus philomelos']);
  });

  it('par lieu : continent, puis pays, puis région, accents ignorés', () => {
    const items = [
      photo(1, 2020, { continent: 'Europe', country: 'France', region: 'Bretagne' }),
      photo(2, 2020, { continent: 'Amérique', country: 'Pérou', region: '' }),
      photo(3, 2020, { continent: 'Europe', country: 'Espagne', region: 'Andalousie' }),
      photo(4, 2020, { continent: 'Europe', country: 'France', region: 'Alsace' }),
      photo(5, 2020, { continent: 'Afrique', country: 'Kenya', region: '' }),
    ];
    expect(groupPhotos(items, 'place', '?').map(([k]) => k)).toEqual([
      'Afrique · Kenya',
      'Amérique · Pérou',
      'Europe · Espagne · Andalousie',
      'Europe · France · Alsace',
      'Europe · France · Bretagne',
    ]);
  });

  it('sans regroupement : une seule section', () => {
    expect(groupPhotos([photo(1, 2020), photo(2, 2021)], '', '?')).toHaveLength(1);
  });
});
