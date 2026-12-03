/** Largeur du panneau de détails (Mes espèces), réglable à la souris et au clavier. */
export const PANEL_WIDTH_DEFAULT = 340;
export const PANEL_WIDTH_MIN = 260;
const PANEL_WIDTH_MAX = 900;
/** Le tableau garde au moins cette largeur à côté du panneau. */
const TABLE_MIN = 360;
const STORAGE_KEY = 'speciarium.especes.panelWidth';

/** Borne la largeur entre le minimum et ce que laisse le conteneur au tableau. */
export function clampPanelWidth(width: number, containerWidth: number): number {
  const max = Math.max(PANEL_WIDTH_MIN, Math.min(PANEL_WIDTH_MAX, containerWidth - TABLE_MIN));
  return Math.round(Math.min(max, Math.max(PANEL_WIDTH_MIN, width)));
}

export function loadPanelWidth(): number {
  const n = Number(localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(n) && n >= PANEL_WIDTH_MIN ? n : PANEL_WIDTH_DEFAULT;
}

export function savePanelWidth(width: number): void {
  localStorage.setItem(STORAGE_KEY, String(width));
}
