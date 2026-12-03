import type { PhotoQuery } from '../api/photos';
import { EMPTY_FILTER } from './emptyFilter';

/** Filtres de la barre latérale transmis à l'API des photos (Mes photos, Ma carte). */
const TEXT_KEYS = [
  'search', 'latin_name', 'french_name', 'details', 'kingdom', 'phylum', 'class_field', 'order_field',
  'family', 'continent', 'country', 'region', 'start_date', 'end_date', 'upload_action_id',
] as const;

/** Lit les filtres de l'URL : mêmes critères sur toutes les pages. */
export function photoQueryFromParams(params: URLSearchParams): PhotoQuery {
  const q: PhotoQuery = {};
  for (const k of TEXT_KEYS) {
    const v = params.get(k)?.trim();
    if (v) q[k] = v;
  }
  if (params.get('year') === EMPTY_FILTER) q.year = EMPTY_FILTER;
  else {
    const year = parseInt(params.get('year') ?? '', 10);
    if (!isNaN(year)) q.year = year;
  }
  const species = parseInt(params.get('species_id') ?? '', 10);
  if (!isNaN(species)) q.species_id = species;
  return q;
}

/** Clé stable des filtres : relance le chargement quand l'un d'eux change. */
export function photoFilterKey(params: URLSearchParams): string {
  return JSON.stringify(photoQueryFromParams(params));
}
