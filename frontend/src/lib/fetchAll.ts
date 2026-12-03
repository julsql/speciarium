import type { Paginated } from '../types/api';
import { mapPool } from '../upload/pool';

/** Taille de page maximale acceptée par l'API (photos : 500, espèces : 200). */
export const PHOTO_PAGE_MAX = 500;
export const SPECIES_PAGE_MAX = 200;

/**
 * Charge toutes les pages d'une liste paginée : la 1re donne le total, les
 * suivantes partent en parallèle (bornées), dans l'ordre des pages.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number, perPage: number) => Promise<Paginated<T>>,
  perPage: number,
  concurrency = 4,
): Promise<T[]> {
  const first = await fetchPage(1, perPage);
  const size = first.per_page || perPage;
  const pages = Math.ceil(first.total / size);
  if (pages <= 1) return first.items;
  const rest = await mapPool(
    Array.from({ length: pages - 1 }, (_, i) => i + 2),
    concurrency,
    (page) => fetchPage(page, size).then((r) => r.items),
  );
  return [...first.items, ...rest.flat()];
}
