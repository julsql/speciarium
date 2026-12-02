import { formatDate, formatDateTime, formatLatestDate } from './format';

describe('format', () => {
  it('formatDate convertit une date ISO en jj/mm/aaaa', () => {
    expect(formatDate('2026-12-02')).toBe('02/12/2026');
    expect(formatDate(null)).toBe('—');
  });

  it('formatLatestDate renvoie la date la plus récente', () => {
    expect(formatLatestDate(['2025-01-01', null, '2026-03-04'])).toBe('04/03/2026');
    expect(formatLatestDate([])).toBe('—');
  });

  it('formatDateTime ajoute l’heure', () => {
    expect(formatDateTime('2026-12-02T09:05:00')).toBe('02/12/2026 à 09h05');
  });
});
