import { clearSession, loadSession, saveSession, SESSION_KEY } from './session';

describe('session d’upload', () => {
  beforeEach(() => localStorage.clear());

  it('mémorise puis relit la session', () => {
    saveSession({ uploadId: 'u1', collectionId: 3, allSent: false });
    expect(loadSession()).toEqual({ uploadId: 'u1', collectionId: 3, allSent: false });
    saveSession({ uploadId: 'u1', collectionId: 3, allSent: true });
    expect(loadSession()?.allSent).toBe(true);
  });

  it('efface la session', () => {
    saveSession({ uploadId: 'u1', collectionId: 3, allSent: true });
    clearSession();
    expect(loadSession()).toBeNull();
  });

  it('ignore un contenu invalide', () => {
    localStorage.setItem(SESSION_KEY, '{pas du json');
    expect(loadSession()).toBeNull();
    localStorage.setItem(SESSION_KEY, JSON.stringify({ uploadId: 1 }));
    expect(loadSession()).toBeNull();
  });
});
