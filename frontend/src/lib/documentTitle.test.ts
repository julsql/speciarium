import i18n from '../i18n';
import { appPageTitle } from './documentTitle';
import { pageForPath } from '../seo/pages';

const t = i18n.getFixedT('fr', 'layout');

describe('appPageTitle', () => {
  it.each([
    ['/especes', 'Speciarium - Mes espèces'],
    ['/photos', 'Speciarium - Mes photos'],
    ['/carte', 'Speciarium - Ma carte'],
    ['/profil', 'Speciarium - Profil'],
    ['/recap', 'Speciarium - Récap'],
    ['/profile/retrospective/abc', 'Speciarium - Récap'],
    ['/forgot-password', 'Speciarium - Mot de passe oublié'],
    ['/reset-password/u/t', 'Speciarium - Nouveau mot de passe'],
  ])('%s → %s', (path, title) => {
    expect(appPageTitle(path, t)).toBe(title);
  });

  it('pages publiques indexées : titre SEO (même format)', () => {
    expect(appPageTitle('/', t)).toBeNull();
    expect(appPageTitle('/login', t)).toBeNull();
    expect(pageForPath('/login')?.title).toBe('Speciarium - Connexion');
    expect(pageForPath('/signup')?.title).toBe('Speciarium - Créer un compte');
  });
});
