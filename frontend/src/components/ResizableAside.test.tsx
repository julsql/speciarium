import { fireEvent, render, screen } from '@testing-library/react';
import { ResizableAside } from './ResizableAside';
import { FILTERS_PANEL } from '../lib/panelWidth';

describe('ResizableAside', () => {
  beforeEach(() => localStorage.clear());

  it('poignée hors de la zone qui défile, réglable au clavier', () => {
    render(<ResizableAside bounds={FILTERS_PANEL} side="left" label="Redimensionner"><p>contenu</p></ResizableAside>);
    const handle = screen.getByRole('separator', { name: 'Redimensionner' });
    // La poignée n'est pas dans le conteneur défilant (sinon la barre de défilement la recouvre).
    expect(screen.getByText('contenu').parentElement).not.toContainElement(handle);

    expect(handle).toHaveAttribute('aria-valuenow', '250');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '270');
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(handle).toHaveAttribute('aria-valuenow', '210');
    expect(localStorage.getItem(FILTERS_PANEL.storageKey)).toBe('210');
  });
});
