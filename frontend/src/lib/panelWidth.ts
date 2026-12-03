/** Largeurs réglables des panneaux latéraux (détails à droite, filtres à gauche). */
export interface PanelBounds {
  storageKey: string;
  defaultWidth: number;
  min: number;
  max: number;
}

export const DETAILS_PANEL: PanelBounds = {
  storageKey: 'speciarium.especes.panelWidth', defaultWidth: 340, min: 260, max: 900,
};
export const FILTERS_PANEL: PanelBounds = {
  storageKey: 'speciarium.sidebar.width', defaultWidth: 250, min: 200, max: 480,
};

/** Le contenu central garde au moins cette largeur à côté du panneau. */
const CONTENT_MIN = 360;

/** Borne la largeur entre le minimum et ce que laisse le conteneur au contenu central. */
export function clampPanelWidth(width: number, containerWidth: number, b: PanelBounds = DETAILS_PANEL): number {
  const max = Math.max(b.min, Math.min(b.max, containerWidth - CONTENT_MIN));
  return Math.round(Math.min(max, Math.max(b.min, width)));
}

export function loadPanelWidth(b: PanelBounds = DETAILS_PANEL): number {
  const n = Number(localStorage.getItem(b.storageKey));
  return Number.isFinite(n) && n >= b.min ? n : b.defaultWidth;
}

export function savePanelWidth(width: number, b: PanelBounds = DETAILS_PANEL): void {
  localStorage.setItem(b.storageKey, String(width));
}
