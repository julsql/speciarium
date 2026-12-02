import { ApiError, apiErrorCode, apiErrorMessage } from './client';

describe('apiErrorMessage', () => {
  it('reprend le message de l’API', () => {
    expect(apiErrorMessage({ payload: { error: 'x', message: 'Le titre est requis.' } })).toBe('Le titre est requis.');
  });

  it('message par défaut sinon', () => {
    expect(apiErrorMessage(new Error('HTTP 500'))).toBe('Une erreur est survenue.');
    expect(apiErrorMessage(null, 'Oups')).toBe('Oups');
  });
});

describe('ApiError / apiErrorCode', () => {
  it('porte le statut et le payload', () => {
    const e = new ApiError(403, { error: 'demo' });
    expect(e).toBeInstanceOf(Error);
    expect(e.status).toBe(403);
    expect(apiErrorCode(e)).toBe('demo');
  });

  it('undefined sans code textuel', () => {
    expect(apiErrorCode(new ApiError(500, null))).toBeUndefined();
    expect(apiErrorCode(new ApiError(400, { error: 42 }))).toBeUndefined();
    expect(apiErrorCode(new Error('x'))).toBeUndefined();
  });
});
