import { EMPTY_FILTER, toDisplayValue, toFilterValue } from './emptyFilter';

describe('filtre « non renseigné »', () => {
  it('libellé choisi → valeur spéciale, et inversement', () => {
    expect(toFilterValue('Non renseigné', 'Non renseigné')).toBe(EMPTY_FILTER);
    expect(toDisplayValue(EMPTY_FILTER, 'Non renseigné')).toBe('Non renseigné');
  });

  it('les autres valeurs passent telles quelles', () => {
    expect(toFilterValue('Chordata', 'Non renseigné')).toBe('Chordata');
    expect(toDisplayValue('2024', 'Non renseigné')).toBe('2024');
  });
});
