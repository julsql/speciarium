import i18n from '../i18n';
import { appPageTitle } from './documentTitle';

const t = i18n.getFixedT('fr', 'layout');

describe('appPageTitle', () => {
  it.each([
    ['/especes', 'Speciarium - Mes espèces'],
    ['/photos', 'Speciarium - Mes photos'],
    ['/carte', 'Speciarium - Ma carte'],
    ['/profil', 'Speciarium - Mon profil'],
    ['/recap', 'Speciarium - Ma rétrospective'],
    ['/profile/retrospective/abc', 'Speciarium - Rétrospective'],
  ])('%s → %s', (path, title) => {
    expect(appPageTitle(path, t)).toBe(title);
  });

  it('pages publiques : pas de titre d’app (titre SEO)', () => {
    expect(appPageTitle('/', t)).toBeNull();
    expect(appPageTitle('/login', t)).toBeNull();
  });
});
