/** Part (en %) d'une valeur dans un total, arrondie à l'unité ; 0 si le total est nul. */
export function sharePercent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
