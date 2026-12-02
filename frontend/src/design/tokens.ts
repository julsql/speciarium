/**
 * Couleurs du design « Cabinet », exposées en variables CSS pour que le thème
 * (clair / sombre, cf. global.css et design/themes.ts) s'applique partout.
 */
export const Tokens = {
  paper: 'var(--paper)',
  paperDark: 'var(--paper-dark)',
  paperLight: 'var(--paper-light)',
  paperEdge: 'var(--paper-edge)',
  ink: 'var(--ink)',
  inkSoft: 'var(--ink-soft)',
  inkMuted: 'var(--ink-muted)',
  inkLight: 'var(--ink-light)',
  forest: 'var(--forest)',
  oxblood: 'var(--oxblood)',
  indigo: 'var(--indigo)',
} as const;

/** Couleur de thème avec opacité (`percent` de 0 à 100). */
export function alpha(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

export const PAPER_BG = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.40   0 0 0 0 0.28   0 0 0 0 0.16   0 0 0 0.07 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/></svg>")`;

export const PAPER_BG_DEEP = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence baseFrequency='0.7' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.38   0 0 0 0 0.25   0 0 0 0 0.14   0 0 0 0.13 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='0.7'/></svg>")`;
