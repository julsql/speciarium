import { applyPin } from './pin';
import type { PhotoSummary, SpeciesRowDto } from '../types/api';

const photo = (id: number, date: string, pinned = false) =>
  ({ id, date, pinned } as unknown as PhotoSummary);
const row = (photos: PhotoSummary[]) => ({ specieId: 1, allPhotos: photos } as unknown as SpeciesRowDto);

describe('applyPin', () => {
  it('place la photo épinglée en tête, une seule épinglée', () => {
    const r = applyPin(row([photo(3, '2024-05-01', true), photo(2, '2024-04-01'), photo(1, '2023-01-01')]), 1);
    expect(r.allPhotos.map((p) => p.id)).toEqual([1, 3, 2]);
    expect(r.allPhotos.filter((p) => p.pinned).map((p) => p.id)).toEqual([1]);
  });

  it('retrait : plus d’épingle, retour à la date décroissante', () => {
    const r = applyPin(row([photo(1, '2023-01-01', true), photo(3, '2024-05-01'), photo(2, '2024-04-01')]), null);
    expect(r.allPhotos.map((p) => p.id)).toEqual([3, 2, 1]);
    expect(r.allPhotos.some((p) => p.pinned)).toBe(false);
  });
});
