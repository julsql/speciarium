/** Entrées triées par valeur décroissante (puis par nom), tronquées à `limit` sauf si `all`. */
export function topEntries(
  counts: Record<string, number>,
  limit: number,
  all = false,
): [string, number][] {
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return all ? sorted : sorted.slice(0, limit);
}
