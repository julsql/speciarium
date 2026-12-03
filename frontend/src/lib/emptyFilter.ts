/** Valeur d'un filtre signifiant « non renseigné » (champ vide en base). */
export const EMPTY_FILTER = '__empty__';

/** Libellé affiché ↔ valeur d'URL : le libellé « Non renseigné » vaut EMPTY_FILTER. */
export function toFilterValue(input: string, emptyLabel: string): string {
  return input === emptyLabel ? EMPTY_FILTER : input;
}

export function toDisplayValue(value: string, emptyLabel: string): string {
  return value === EMPTY_FILTER ? emptyLabel : value;
}
