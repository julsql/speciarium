import { nextSort } from './sortCycle';

describe('nextSort', () => {
  it('1er clic : croissant', () => {
    expect(nextSort(null, 'family')).toEqual({ sort: 'family', direction: 'asc' });
  });
  it('2e clic : décroissant', () => {
    expect(nextSort({ sort: 'family', direction: 'asc' }, 'family'))
      .toEqual({ sort: 'family', direction: 'desc' });
  });
  it('3e clic : tri retiré', () => {
    expect(nextSort({ sort: 'family', direction: 'desc' }, 'family')).toBeNull();
  });
  it('autre colonne : repart en croissant', () => {
    expect(nextSort({ sort: 'family', direction: 'desc' }, 'country'))
      .toEqual({ sort: 'country', direction: 'asc' });
  });
});
