/** Colonnes visibles du tableau des espèces : défauts, défauts propres à un utilisateur, choix. */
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

/** Défauts propres à certains utilisateurs (leurs colonnes habituelles). */
export const USER_DEFAULT_COLUMNS: Record<string, Columns> = {
  ludo: on('photo', 'latin', 'french', 'phylum', 'class', 'order', 'family',
    'continent', 'country', 'year', 'date', 'n'),
};

const KEY = 'speciarium:visibleColumns:v5';
const LEGACY_KEY = 'speciarium:visibleColumns:v4';

export function defaultColumns(username?: string): Columns {
  return (username && USER_DEFAULT_COLUMNS[username]) || DEFAULT_COLUMNS;
}

function read(storage: Storage, key: string): Columns | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as Columns) : null;
  } catch {
    return null;
  }
}

/**
 * Défauts de l'utilisateur + ses choix (seuls les écarts aux défauts sont stockés : un
 * changement de défaut s'applique donc à ceux qui n'ont rien modifié). Un utilisateur à
 * défauts propres reprend ses anciens choix (v4) en y ajoutant l'embranchement.
 */
export function loadColumns(username: string | undefined, storage: Storage = localStorage): Columns {
  const base = defaultColumns(username);
  let choices = read(storage, `${KEY}:${username ?? ''}`);
  if (!choices && username && USER_DEFAULT_COLUMNS[username]) {
    const legacy = read(storage, LEGACY_KEY);
    if (legacy) choices = { ...legacy, phylum: true };
  }
  return { ...base, ...(choices ?? {}) };
}

export function saveColumns(
  username: string | undefined, visible: Columns, storage: Storage = localStorage,
): void {
  const base = defaultColumns(username);
  const diff = Object.fromEntries(Object.entries(visible).filter(([k, v]) => base[k] !== v));
  try {
    storage.setItem(`${KEY}:${username ?? ''}`, JSON.stringify(diff));
  } catch {
    /* stockage plein ou désactivé : choix non conservé */
  }
}
