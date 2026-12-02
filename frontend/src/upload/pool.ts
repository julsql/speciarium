/** Nombre de fichiers analysés en parallèle (hash + EXIF, redimensionnement). */
export const ANALYSIS_CONCURRENCY = 6;

/**
 * Applique `worker` à chaque élément avec au plus `concurrency` tâches simultanées.
 * Les résultats gardent l'ordre d'entrée ; la première erreur rejette la promesse
 * (les tâches en cours se terminent mais aucune nouvelle n'est lancée).
 */
export async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  onDone?: (doneCount: number) => void,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  let failed = false;
  async function lane() {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        results[i] = await worker(items[i], i);
      } catch (e) {
        failed = true;
        throw e;
      }
      onDone?.(++done);
    }
  }
  const lanes = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, lane);
  await Promise.all(lanes);
  return results;
}
