import type { SpeciesRowDto } from '../types/api';

/**
 * Applique localement une épingle (ou son retrait, `photoId = null`) à une ligne d'espèce :
 * une seule photo épinglée, placée en tête (vignette du tableau), les autres gardent leur ordre.
 */
export function applyPin(row: SpeciesRowDto, photoId: number | null): SpeciesRowDto {
  const photos = row.allPhotos.map((p) => ({ ...p, pinned: p.id === photoId }));
  const pinned = photos.filter((p) => p.pinned);
  const rest = photos.filter((p) => !p.pinned);
  if (photoId == null) {
    // Retour à l'ordre par défaut : date décroissante, puis id décroissant.
    rest.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id - a.id);
  }
  return { ...row, allPhotos: [...pinned, ...rest] };
}
