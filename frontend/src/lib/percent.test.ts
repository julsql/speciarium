import { barPercent, sharePercent } from './percent';

describe('sharePercent', () => {
  it('arrondit la part à l’unité', () => {
    expect(sharePercent(24, 35)).toBe(69);
    expect(sharePercent(11, 35)).toBe(31);
  });

  it('0 quand le total est nul', () => {
    expect(sharePercent(0, 0)).toBe(0);
  });
});

describe('barPercent', () => {
  it('la valeur maximale remplit la barre', () => {
    expect(barPercent(40, 40)).toBe(100);
    expect(barPercent(10, 40)).toBe(25);
  });
  it('0 si la colonne est vide', () => {
    expect(barPercent(0, 0)).toBe(0);
  });
});
