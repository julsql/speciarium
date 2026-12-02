import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderToString } from 'react-dom/server';
import i18n from '../i18n';
import { Landing, FEATURE_KEYS } from './Landing';

describe('Landing', () => {
  it('présente le site, ses fonctionnalités et les accès', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Votre encyclopédie personnelle des espèces' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute('href', '/signup');
    FEATURE_KEYS.forEach((k) => expect(
      screen.getByRole('heading', { name: i18n.t(`landing:features.${k}.title`) }),
    ).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: "Catalogue d'espèces" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'contact@speciarium.julsql.fr' })).toHaveAttribute(
      'href', 'mailto:contact@speciarium.julsql.fr');
  });

  it('déclenche le mode témoin', async () => {
    const onDemo = vi.fn();
    render(<MemoryRouter><Landing onDemo={onDemo} /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Visiter en mode témoin' }));
    expect(onDemo).toHaveBeenCalled();
  });

  it('se rend côté serveur (pré-rendu SEO)', () => {
    const html = renderToString(<MemoryRouter><Landing /></MemoryRouter>);
    expect(html).toContain('Comment ça marche');
    expect(html).toContain('Giraffa camelopardalis angolensis');
  });
});
