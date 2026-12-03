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

describe('ResizableAside — repli', () => {
  beforeEach(() => localStorage.clear());
  const labels = { collapse: 'Masquer les filtres', expand: 'Afficher les filtres' };

  it('le chevron replie complètement puis rouvre le panneau, état mémorisé', () => {
    const { unmount } = render(
      <ResizableAside bounds={FILTERS_PANEL} side="left" label="Redimensionner" collapse={labels}>
        <p>contenu</p>
      </ResizableAside>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les filtres' }));
    expect(screen.queryByText('contenu')).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.getByRole('button', { name: 'Afficher les filtres' })).toHaveAttribute('aria-expanded', 'false');
    unmount();

    // Rechargement : reste replié
    render(
      <ResizableAside bounds={FILTERS_PANEL} side="left" label="Redimensionner" collapse={labels}>
        <p>contenu</p>
      </ResizableAside>,
    );
    expect(screen.queryByText('contenu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher les filtres' }));
    expect(screen.getByText('contenu')).toBeInTheDocument();
  });

  it('sans option de repli : pas de chevron', () => {
    render(<ResizableAside bounds={FILTERS_PANEL} side="left" label="R"><p>x</p></ResizableAside>);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
