import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { PanelBounds } from '../lib/panelWidth';
import { useResizableWidth } from './useResizableWidth';

/** Libellés du bouton de repli (panneau repliable uniquement). */
export interface CollapseLabels {
  collapse: string;
  expand: string;
}

const collapsedKey = (b: PanelBounds) => `${b.storageKey}.collapsed`;

/**
 * Panneau latéral à largeur réglable. La poignée est posée sur le trait de séparation, hors
 * de la zone qui défile (sinon la barre de défilement la recouvre). Avec `collapse`, un
 * chevron sur ce trait replie complètement le panneau (état mémorisé) et le rouvre.
 */
export function ResizableAside({ bounds, side, label, style, collapse, children }: {
  bounds: PanelBounds;
  /** Côté de l'écran où se trouve le panneau. */
  side: 'left' | 'right';
  label: string;
  /** Style de la zone de contenu (padding, fond…). */
  style?: CSSProperties;
  collapse?: CollapseLabels;
  children: ReactNode;
}) {
  const { width, ref, handleProps } = useResizableWidth(bounds, side);
  const [collapsed, setCollapsed] = useState(
    () => !!collapse && localStorage.getItem(collapsedKey(bounds)) === '1');
  const contentId = useId();
  const border = style?.borderLeft ?? style?.borderRight;
  const edge = side === 'left' ? 'right' : 'left';

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(collapsedKey(bounds), next ? '1' : '0');
  }

  // Chevron pointant vers l'ouverture (replié) ou vers la fermeture (ouvert).
  const pointsRight = (side === 'left') === collapsed;

  return (
    <aside ref={ref} style={{
      position: 'relative',
      flex: collapsed ? '0 0 0px' : `0 0 ${width}px`, width: collapsed ? 0 : width,
      minWidth: collapsed ? 0 : bounds.min,
      alignSelf: 'stretch', height: '100%', maxHeight: '100%', display: 'flex',
      [side === 'left' ? 'borderRight' : 'borderLeft']: border,
      zIndex: 3,
    }}>
      {!collapsed && (
        <div id={contentId} style={{
          ...style, borderLeft: undefined, borderRight: undefined,
          flex: 1, minWidth: 0, boxSizing: 'border-box', overflowY: 'auto', overflowX: 'hidden',
        }}>
          {children}
        </div>
      )}
      {!collapsed && <div {...handleProps} aria-label={label} title={label} />}
      {collapse && (
        <button type="button" className="panel-collapse" onClick={toggle}
          aria-expanded={!collapsed} aria-controls={contentId}
          aria-label={collapsed ? collapse.expand : collapse.collapse}
          title={collapsed ? collapse.expand : collapse.collapse}
          style={{ [edge]: -12 }}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={pointsRight ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />
          </svg>
        </button>
      )}
    </aside>
  );
}
