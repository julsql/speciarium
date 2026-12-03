/**
 * Colonnes visibles du tableau des espèces, enregistrées en base (`speciesColumns`).
 * Vide : l'utilisateur n'a rien changé, il suit les défauts. Dès son premier changement,
 * l'état complet de toutes les colonnes est enregistré.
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

/** Colonnes affichées : choix enregistrés, sinon défauts (une colonne ajoutée plus tard prend son défaut). */
export function columnsFor(saved?: Columns | null): Columns {
  const known = Object.fromEntries(
    Object.entries(saved ?? {}).filter(([k, v]) => k in ALL_OFF && typeof v === 'boolean'));
  return { ...DEFAULT_COLUMNS, ...known };
}

/** Ce qui est enregistré : l'état complet de toutes les colonnes. */
export function columnChoices(visible: Columns): Columns {
  return Object.fromEntries(Object.keys(ALL_OFF).map((k) => [k, Boolean(visible[k])]));
}
