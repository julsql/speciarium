import type { PhotoDto } from '../types/api';

export type Grouping = '' | 'year' | 'species' | 'place';

/**
 * Regroupe les photos en sections ordonnées :
 * - par année : la plus récente d'abord, photos sans année en dernier ;
 * - par espèce : ordre alphabétique du nom latin ;
 * - par lieu : ordre alphabétique continent, puis pays, puis région.
 * Dans une section, les photos gardent l'ordre de l'API (plus récente d'abord).
 */
export function groupPhotos(
  items: PhotoDto[],
  grouping: Grouping,
  unknownYearLabel: string,
): [string, PhotoDto[]][] {
  const sections = new Map<string, PhotoDto[]>();
  const years = new Map<string, number>();
  // Critères de tri alphabétique de chaque section (espèce, lieu).
  const sortKeys = new Map<string, string[]>();
  for (const p of items) {
    let key = '';
    if (grouping === 'year') {
      key = p.year ? String(p.year) : unknownYearLabel;
      years.set(key, p.year ?? Number.NEGATIVE_INFINITY);
    } else if (grouping === 'species') {
      key = `${p.latinName}${p.frenchName ? ' · ' + p.frenchName : ''}`;
      sortKeys.set(key, [p.latinName ?? '', p.frenchName ?? '']);
    } else if (grouping === 'place') {
      const parts = [p.continent, p.country, p.region].filter(Boolean);
      key = parts.join(' · ');
      sortKeys.set(key, [p.continent ?? '', p.country ?? '', p.region ?? '']);
    }
    const list = sections.get(key);
    if (list) list.push(p);
    else sections.set(key, [p]);
  }
  const entries = [...sections.entries()];
  if (grouping === 'year') entries.sort(([a], [b]) => years.get(b)! - years.get(a)!);
  else if (grouping === 'species' || grouping === 'place') {
    entries.sort(([a], [b]) => compareKeys(sortKeys.get(a)!, sortKeys.get(b)!));
  }
  return entries;
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Compare champ par champ ; un champ vide passe après les valeurs renseignées. */
function compareKeys(a: string[], b: string[]): number {
  for (let i = 0; i < a.length; i++) {
    if (!a[i] !== !b[i]) return a[i] ? -1 : 1;
    const c = collator.compare(a[i], b[i]);
    if (c !== 0) return c;
  }
  return 0;
}
