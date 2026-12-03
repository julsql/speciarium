import {
  clampPanelWidth, DETAILS_PANEL, FILTERS_PANEL, loadPanelWidth, savePanelWidth,
} from './panelWidth';

const PANEL_WIDTH_DEFAULT = DETAILS_PANEL.defaultWidth;
const PANEL_WIDTH_MIN = DETAILS_PANEL.min;

describe('clampPanelWidth', () => {
  it('garde une largeur dans les bornes', () => {
    expect(clampPanelWidth(500, 1600)).toBe(500);
  });
  it('ne descend pas sous le minimum', () => {
    expect(clampPanelWidth(100, 1600)).toBe(PANEL_WIDTH_MIN);
  });
  it('laisse au tableau sa largeur minimale', () => {
    expect(clampPanelWidth(800, 1000)).toBe(640);
  });
  it('plafonne à 900 px sur très grand écran', () => {
    expect(clampPanelWidth(2000, 4000)).toBe(900);
  });
});

describe('loadPanelWidth / savePanelWidth', () => {
  beforeEach(() => localStorage.clear());
  it('valeur par défaut sans préférence', () => {
    expect(loadPanelWidth()).toBe(PANEL_WIDTH_DEFAULT);
  });
  it('relit la largeur enregistrée', () => {
    savePanelWidth(480);
    expect(loadPanelWidth()).toBe(480);
  });
});

describe('panneau de filtres', () => {
  beforeEach(() => localStorage.clear());
  it('bornes propres et stockage séparé du panneau de détails', () => {
    expect(clampPanelWidth(100, 1600, FILTERS_PANEL)).toBe(200);
    expect(clampPanelWidth(1000, 1600, FILTERS_PANEL)).toBe(480);
    savePanelWidth(300, FILTERS_PANEL);
    expect(loadPanelWidth(FILTERS_PANEL)).toBe(300);
    expect(loadPanelWidth()).toBe(DETAILS_PANEL.defaultWidth);
  });
});
