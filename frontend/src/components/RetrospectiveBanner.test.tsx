import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { RetrospectiveBanner, bannerStorageKey } from './RetrospectiveBanner';

function renderBanner(year = 2026) {
  return render(<MemoryRouter><RetrospectiveBanner year={year} /></MemoryRouter>);
}

describe('RetrospectiveBanner', () => {
  beforeEach(() => localStorage.clear());

  it('affiche le lien vers le récap', () => {
    renderBanner();
    expect(screen.getByText('Ton récap 2026 est prêt !')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir mon récap' })).toHaveAttribute('href', '/recap');
  });

  it('se masque et mémorise le choix pour l’année', async () => {
    renderBanner();
    await userEvent.click(screen.getByRole('button', { name: 'Masquer le bandeau du récap' }));
    expect(screen.queryByText('Voir mon récap')).not.toBeInTheDocument();
    expect(localStorage.getItem(bannerStorageKey(2026))).toBe('1');
  });

  it('reste masqué si déjà fermé, mais revient l’année suivante', () => {
    localStorage.setItem(bannerStorageKey(2026), '1');
    const { unmount } = renderBanner(2026);
    expect(screen.queryByText('Voir mon récap')).not.toBeInTheDocument();
    unmount();
    renderBanner(2027);
    expect(screen.getByText('Voir mon récap')).toBeInTheDocument();
  });
});
