import { sharePercent } from './percent';

describe('sharePercent', () => {
  it('arrondit la part à l’unité', () => {
    expect(sharePercent(24, 35)).toBe(69);
    expect(sharePercent(11, 35)).toBe(31);
  });

  it('0 quand le total est nul', () => {
    expect(sharePercent(0, 0)).toBe(0);
  });
});
