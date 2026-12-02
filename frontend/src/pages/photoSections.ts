import type { PhotoDto } from '../types/api';

export type Grouping = '' | 'year' | 'species' | 'place';

/**
 * Regroupe les photos en sections ordonnées. Par année : la plus récente
 * d'abord, photos sans année en dernier. Sinon : ordre d'apparition (l'API
 * renvoie les photos de la plus récente à la plus ancienne).
 */
export function groupPhotos(
  items: PhotoDto[],
  grouping: Grouping,
  unknownYearLabel: string,
): [string, PhotoDto[]][] {
  const sections = new Map<string, PhotoDto[]>();
  const years = new Map<string, number>();
  for (const p of items) {
    let key = '';
    if (grouping === 'year') {
      key = p.year ? String(p.year) : unknownYearLabel;
      years.set(key, p.year ?? Number.NEGATIVE_INFINITY);
    } else if (grouping === 'species') {
      key = `${p.latinName}${p.frenchName ? ' · ' + p.frenchName : ''}`;
    } else if (grouping === 'place') {
      key = `${p.country}${p.region ? ' · ' + p.region : ''}`;
    }
    const list = sections.get(key);
    if (list) list.push(p);
    else sections.set(key, [p]);
  }
  const entries = [...sections.entries()];
  if (grouping === 'year') entries.sort(([a], [b]) => years.get(b)! - years.get(a)!);
  return entries;
}
