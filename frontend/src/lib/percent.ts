/** Part (en %) d'une valeur dans un total, arrondie à l'unité ; 0 si le total est nul. */
export function sharePercent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

/** Longueur de barre (en %) relative au maximum de la colonne : la plus grande valeur remplit la barre. */
export function barPercent(value: number, max: number): number {
  return max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
}
