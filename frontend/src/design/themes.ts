/**
 * Thèmes et fonds de carte : libellés (i18n) des noms techniques stockés en
 * base (partagés avec l'ancienne app Django), et application du mode clair/sombre.
 */

import type { ParseKeys } from 'i18next';
import i18n from '../i18n';

export type ThemeMode = 'light' | 'dark';

type ProfilKey = ParseKeys<'profil'>;

/** Clés de traduction (namespace `profil`) du libellé et de la description. */
interface LabelKeys {
  label: ProfilKey;
  description: ProfilKey;
}

interface Labelled {
  label: string;
  description: string;
}

/**
 * `default` = clair, `dark` = sombre. L'ancien `modern` (Django) n'est plus proposé :
 * l'API le traite comme le thème clair (repli `light` de themeMode).
 */
export const THEME_LABELS: Record<string, LabelKeys & { mode: ThemeMode }> = {
  default: { label: 'themes.default.label', description: 'themes.default.description', mode: 'light' },
  dark: { label: 'themes.dark.label', description: 'themes.dark.description', mode: 'dark' },
};

export const MAP_TILES_LABELS: Record<string, LabelKeys> = {
  default: { label: 'mapTiles.default.label', description: 'mapTiles.default.description' },
  fr: { label: 'mapTiles.fr.label', description: 'mapTiles.fr.description' },
};

/** Libellé affichable : traduction connue, sinon la description saisie en base. */
export function labelOf(
  labels: Record<string, LabelKeys>,
  item: { name: string; description: string },
): Labelled {
  const keys = labels[item.name];
  if (!keys) return { label: item.description || item.name, description: '' };
  return {
    label: i18n.t(keys.label, { ns: 'profil' }),
    description: i18n.t(keys.description, { ns: 'profil' }),
  };
}

export function themeMode(themeName: string | null | undefined): ThemeMode {
  return (themeName && THEME_LABELS[themeName]?.mode) || 'light';
}

const STORAGE_KEY = 'speciarium:theme';

/** Applique le mode au document et le mémorise (évite un flash au rechargement). */
export function applyThemeMode(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* stockage indisponible */
  }
}

export function storedThemeMode(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
