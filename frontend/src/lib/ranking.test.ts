import { topEntries } from './ranking';

const counts = { Aves: 24, Insecta: 9, Mammalia: 11, Reptilia: 2, Amphibia: 2, Anthozoa: 3 };

describe('topEntries', () => {
  it('garde les N premières, de la plus grande à la plus petite', () => {
    expect(topEntries(counts, 3).map(([k]) => k)).toEqual(['Aves', 'Mammalia', 'Insecta']);
  });

  it('départage les ex æquo par ordre alphabétique', () => {
    expect(topEntries(counts, 6).slice(-2).map(([k]) => k)).toEqual(['Amphibia', 'Reptilia']);
  });

  it('renvoie tout quand on déplie', () => {
    expect(topEntries(counts, 3, true)).toHaveLength(6);
  });
});
