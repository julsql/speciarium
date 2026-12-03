/**
 * Cache mémoire des lectures de l'API, le temps de la page : changer d'onglet (espèces,
 * photos, carte) réaffiche les données sans les recharger. Il disparaît au rechargement
 * de la page ou dans un nouvel onglet, et il est vidé à chaque écriture (épingle, upload,
 * connexion…) : on ne montre jamais des données qu'on sait périmées.
 */
const MAX_ENTRIES = 40;
const store = new Map<string, unknown>();

export function peekCache<T>(key: string): T | undefined {
  return store.get(key) as T | undefined;
}

export function writeCache(key: string, value: unknown): void {
  store.delete(key);
  store.set(key, value);
  // Les plus anciennes entrées partent d'abord (ordre d'insertion de la Map).
  while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
}

export function clearCache(): void {
  store.clear();
}

/** Valeur en cache, sinon chargée puis mise en cache (les erreurs ne sont pas gardées). */
export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = peekCache<T>(key);
  if (hit !== undefined) return hit;
  const value = await load();
  writeCache(key, value);
  return value;
}
