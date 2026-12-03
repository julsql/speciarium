/**
 * Colonnes visibles du tableau des espèces. Les choix de chaque utilisateur sont enregistrés
 * en base (`speciesColumns`), sous forme d'écarts aux défauts : un changement de défaut
 * s'applique donc à ceux qui n'ont pas modifié la colonne concernée.
 */
export type Columns = Record<string, boolean>;

const ALL_OFF: Columns = {
  photo: false, latin: false, french: false, kingdom: false, phylum: false,
  class: false, order: false, family: false, genus: false,
  continent: false, country: false, region: false, year: false,
  date: false, comments: false, n: false,
};

const on = (...keys: string[]): Columns =>
  ({ ...ALL_OFF, ...Object.fromEntries(keys.map((k) => [k, true])) });

/** Défaut pour tous. */
export const DEFAULT_COLUMNS = on(
  'photo', 'latin', 'french', 'order', 'continent', 'country', 'year', 'date', 'comments',
);

/** Colonnes affichées : défauts + choix enregistrés de l'utilisateur. */
export function columnsFor(saved?: Columns | null): Columns {
  const known = Object.fromEntries(
    Object.entries(saved ?? {}).filter(([k, v]) => k in ALL_OFF && typeof v === 'boolean'));
  return { ...DEFAULT_COLUMNS, ...known };
}

/** Ce qui est enregistré : seulement les écarts aux défauts. */
export function columnChoices(visible: Columns): Columns {
  return Object.fromEntries(Object.entries(visible).filter(([k, v]) => DEFAULT_COLUMNS[k] !== v));
}
