import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Tokens } from '../design/tokens';

/** Bloc gris animé (forme d'un contenu en cours de chargement). */
export function SkeletonBlock({ w = '100%', h = 12, style }: {
  w?: number | string; h?: number | string; style?: CSSProperties;
}) {
  return <span className="skeleton" aria-hidden="true" style={{ width: w, height: h, ...style }} />;
}

/** Grille de cartes photo factices (Mes photos), aux mêmes dimensions que les vraies. */
export function PhotoCardsSkeleton({ height, count = 18 }: { height: number; count?: number }) {
  const { t } = useTranslation('common');
  return (
    <div role="status" aria-label={t('loading')} style={{
      display: 'grid', gap: 10,
      gridTemplateColumns: `repeat(auto-fill, minmax(${height + 20}px, 1fr))`,
    }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ background: Tokens.paperLight, padding: 4, border: `1px solid ${Tokens.inkLight}` }}>
          <SkeletonBlock h={height} style={{ display: 'block' }} />
          <div style={{ padding: '7px 4px 4px', display: 'grid', gap: 5 }}>
            <SkeletonBlock w="75%" h={11} />
            <SkeletonBlock w="50%" h={9} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Lignes factices du tableau des espèces. */
export function TableRowsSkeleton({ columns, rows = 10, thumb }: {
  columns: number; rows?: number; thumb?: number;
}) {
  const { t } = useTranslation('common');
  // Largeurs variées : l'œil lit des colonnes plutôt qu'un bloc uniforme.
  const widths = ['70%', '55%', '80%', '45%', '60%', '35%'];
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden={r > 0} role={r === 0 ? 'status' : undefined}
          aria-label={r === 0 ? t('loading') : undefined}
          style={{ borderBottom: `1px dotted ${Tokens.inkLight}` }}>
          {Array.from({ length: columns }, (_, c) => (
            <td key={c} style={{ padding: '10px 12px' }}>
              {c === 0 && thumb
                ? <SkeletonBlock w={thumb} h={thumb} style={{ display: 'block' }} />
                : <SkeletonBlock w={widths[(r + c) % widths.length]} h={12} />}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
