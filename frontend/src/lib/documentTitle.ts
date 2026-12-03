import type { TFunction } from 'i18next';

const APP = 'Speciarium';

/** Clé i18n (namespace layout) du nom de chaque page de l'app. */
const PAGE_KEYS: [RegExp, string][] = [
  [/^\/especes\/?$/, 'header.nav.especes.label'],
  [/^\/photos\/?$/, 'header.nav.photos.label'],
  [/^\/carte\/?$/, 'header.nav.carte.label'],
  [/^\/profil\/?$/, 'pageTitle.profil'],
  [/^\/recap\/?$/, 'pageTitle.recap'],
  [/^\/profile\/retrospective\//, 'pageTitle.sharedRecap'],
  [/^\/forgot-password\/?$/, 'pageTitle.forgotPassword'],
  [/^\/reset-password\//, 'pageTitle.resetPassword'],
];

/** Titre de l'onglet : « Speciarium - Mes espèces » ; null si la page n'en a pas. */
export function appPageTitle(pathname: string, t: TFunction<'layout'>): string | null {
  const hit = PAGE_KEYS.find(([re]) => re.test(pathname));
  return hit ? `${APP} - ${t(hit[1] as never)}` : null;
}
