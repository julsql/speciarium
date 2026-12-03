export type SortState = { sort: string; direction: 'asc' | 'desc' } | null;

/** Clic sur l'en-tête : croissant → décroissant → plus de tri (ordre par défaut). */
export function nextSort(current: SortState, key: string): SortState {
  if (!current || current.sort !== key) return { sort: key, direction: 'asc' };
  if (current.direction === 'asc') return { sort: key, direction: 'desc' };
  return null;
}
