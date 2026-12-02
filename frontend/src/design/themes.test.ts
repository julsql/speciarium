import { applyThemeMode, labelOf, MAP_TILES_LABELS, storedThemeMode, THEME_LABELS, themeMode } from './themes';

describe('themes', () => {
  beforeEach(() => localStorage.clear());

  it('traduit les noms techniques', () => {
    expect(labelOf(THEME_LABELS, { name: 'default', description: 'x' }).label).toBe('Clair');
    expect(labelOf(THEME_LABELS, { name: 'dark', description: 'x' }).label).toBe('Sombre');
    expect(labelOf(MAP_TILES_LABELS, { name: 'fr', description: 'x' }).label).toBe('En français');
  });

  it('se rabat sur la description pour un nom inconnu', () => {
    expect(labelOf(MAP_TILES_LABELS, { name: 'topo', description: 'Carte topographique' }).label)
      .toBe('Carte topographique');
  });

  it('dark est sombre ; default et l’ancien modern sont clairs', () => {
    expect(themeMode('dark')).toBe('dark');
    expect(themeMode('modern')).toBe('light');
    expect(themeMode('default')).toBe('light');
    expect(themeMode(null)).toBe('light');
  });

  it('applique et mémorise le mode', () => {
    applyThemeMode('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(storedThemeMode()).toBe('dark');
    applyThemeMode('light');
    expect(storedThemeMode()).toBe('light');
  });
});
