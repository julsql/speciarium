/**
 * Internationalisation (react-i18next). Les textes sont rangés par namespace
 * dans `fr/<namespace>.json`. Pluriels : clés `_one` / `_other`, résolues avec
 * `Intl.PluralRules` — en français 0 et 1 sont au singulier.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import auth from './fr/auth.json';
import carte from './fr/carte.json';
import common from './fr/common.json';
import especes from './fr/especes.json';
import landing from './fr/landing.json';
import layout from './fr/layout.json';
import photos from './fr/photos.json';
import profil from './fr/profil.json';
import retrospective from './fr/retrospective.json';

export const resources = {
  fr: { common, auth, landing, layout, especes, photos, carte, profil, retrospective },
} as const;

export const defaultNS = 'common';

i18n.use(initReactI18next).init({
  lng: 'fr',
  fallbackLng: 'fr',
  supportedLngs: ['fr'],
  ns: Object.keys(resources.fr),
  defaultNS,
  resources,
  // Initialisation synchrone : nécessaire au pré-rendu (SSR) de la landing.
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
