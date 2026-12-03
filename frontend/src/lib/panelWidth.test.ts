import {
  clampPanelWidth, loadPanelWidth, PANEL_WIDTH_DEFAULT, PANEL_WIDTH_MIN, savePanelWidth,
} from './panelWidth';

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
