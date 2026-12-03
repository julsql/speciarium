import type { SortState } from "./sortCycle";

export type GroupedRow = { name: string; isTotal?: boolean };

const collator = new Intl.Collator("fr", {
  sensitivity: "base",
  numeric: true,
});
const UNSPECIFIED = "Non spécifié";

/**
 * Trie les lignes du « grouper par ». `name` : ordre alphabétique/numérique (années
 * dans l'ordre), « Non spécifié » comme une valeur après Z ; `collection_<id>` : effectif.
 * La ligne « Total en commun » reste en tête ; sans tri, ordre de l'API (total décroissant).
 */
export function sortGroupedRows<T extends GroupedRow>(
  rows: T[],
  sort: SortState,
): T[] {
  if (!sort) return rows;
  const head = rows.filter((r) => r.isTotal);
  const body = rows.filter((r) => !r.isTotal);
  const dir = sort.direction === "asc" ? 1 : -1;
  const sorted = [...body].sort((a, b) => {
    if (sort.sort === "name") {
      const ua = a.name === UNSPECIFIED,
        ub = b.name === UNSPECIFIED;
      // « Non spécifié » = après Z : en fin de tri croissant, en tête de tri décroissant.
      if (ua !== ub) return dir * (ua ? 1 : -1);
      return dir * collator.compare(a.name, b.name);
    }
    const count = (r: T) =>
      Number((r as Record<string, unknown>)[sort.sort]) || 0;
    const c = count(a) - count(b);
    return c !== 0 ? dir * c : collator.compare(a.name, b.name);
  });
  return [...head, ...sorted];
}
