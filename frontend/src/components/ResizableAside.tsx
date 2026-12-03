import type { CSSProperties, ReactNode } from 'react';
import type { PanelBounds } from '../lib/panelWidth';
import { useResizableWidth } from './useResizableWidth';

/**
 * Panneau latéral à largeur réglable. La poignée est posée sur le bord intérieur, hors de
 * la zone qui défile : sinon la barre de défilement verticale la recouvre (bord droit).
 */
export function ResizableAside({ bounds, side, label, style, children }: {
  bounds: PanelBounds;
  /** Côté de l'écran où se trouve le panneau. */
  side: 'left' | 'right';
  label: string;
  /** Style de la zone de contenu (padding, fond…). */
  style?: CSSProperties;
  children: ReactNode;
}) {
  const { width, ref, handleProps } = useResizableWidth(bounds, side);
  return (
    <aside ref={ref} style={{
      position: 'relative', flex: `0 0 ${width}px`, width, minWidth: bounds.min,
      alignSelf: 'stretch', height: '100%', maxHeight: '100%', display: 'flex',
      [side === 'left' ? 'borderRight' : 'borderLeft']: style?.borderLeft ?? style?.borderRight,
    }}>
      <div style={{
        ...style, borderLeft: undefined, borderRight: undefined,
        flex: 1, minWidth: 0, boxSizing: 'border-box', overflowY: 'auto', overflowX: 'hidden',
      }}>
        {children}
      </div>
      <div {...handleProps} aria-label={label} title={label} />
    </aside>
  );
}
