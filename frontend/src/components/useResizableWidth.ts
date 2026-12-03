import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clampPanelWidth, loadPanelWidth, savePanelWidth, type PanelBounds } from '../lib/panelWidth';

/**
 * Largeur d'un panneau latéral réglable en tirant sa poignée (ou aux flèches),
 * mémorisée dans le navigateur. `side` : côté de l'écran où est le panneau
 * (sa poignée est sur le bord opposé).
 */
export function useResizableWidth(bounds: PanelBounds, side: 'left' | 'right') {
  const [width, setWidth] = useState(() => loadPanelWidth(bounds));
  const ref = useRef<HTMLElement>(null);
  const containerWidth = () => ref.current?.parentElement?.clientWidth || window.innerWidth;
  // Panneau à droite : tirer vers la gauche l'élargit ; à gauche, l'inverse.
  const sign = side === 'right' ? -1 : 1;

  function apply(next: number) {
    const w = clampPanelWidth(next, containerWidth(), bounds);
    setWidth(w);
    return w;
  }

  function onPointerDown(e: PointerEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    let last = startWidth;
    const move = (ev: globalThis.PointerEvent) => { last = apply(startWidth + sign * (ev.clientX - startX)); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      savePanelWidth(last, bounds);
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 60 : 20;
    const grow = side === 'right' ? 'ArrowLeft' : 'ArrowRight';
    const shrink = side === 'right' ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === grow) savePanelWidth(apply(width + step), bounds);
    else if (e.key === shrink) savePanelWidth(apply(width - step), bounds);
    else return;
    e.preventDefault();
  }

  const handleProps = {
    role: 'separator' as const,
    'aria-orientation': 'vertical' as const,
    tabIndex: 0,
    'aria-valuenow': width,
    'aria-valuemin': bounds.min,
    'aria-valuemax': bounds.max,
    onPointerDown,
    onKeyDown,
    onDoubleClick: () => savePanelWidth(apply(bounds.defaultWidth), bounds),
    className: `panel-resizer panel-resizer--${side === 'right' ? 'start' : 'end'}`,
  };

  return { width, ref, handleProps };
}
