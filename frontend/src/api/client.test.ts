import { apiErrorMessage } from './client';

describe('apiErrorMessage', () => {
  it('reprend le message de l’API', () => {
    expect(apiErrorMessage({ payload: { error: 'x', message: 'Le titre est requis.' } })).toBe('Le titre est requis.');
  });

  it('message par défaut sinon', () => {
    expect(apiErrorMessage(new Error('HTTP 500'))).toBe('Une erreur est survenue.');
    expect(apiErrorMessage(null, 'Oups')).toBe('Oups');
  });
});
