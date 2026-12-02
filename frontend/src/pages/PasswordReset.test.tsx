import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PageForgotPassword, PageResetPassword } from './PasswordReset';

function mockFetch(...responses: { status: number; body?: unknown }[]) {
  const fn = vi.fn();
  responses.forEach((r) => fn.mockResolvedValueOnce({
    ok: r.status < 400,
    status: r.status,
    json: async () => r.body ?? {},
    text: async () => '',
  }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

function renderReset() {
  return render(
    <MemoryRouter initialEntries={['/reset-password/MQ/tok-en']}>
      <Routes><Route path="/reset-password/:uid/:token" element={<PageResetPassword />} /></Routes>
    </MemoryRouter>,
  );
}

describe('PageForgotPassword', () => {
  it('envoie la demande puis affiche la confirmation neutre', async () => {
    const fetch = mockFetch({ status: 204 });
    render(<MemoryRouter><PageForgotPassword /></MemoryRouter>);
    await userEvent.type(screen.getByLabelText('Adresse email'), 'a@test.local');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect(await screen.findByText('Email envoyé')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/auth/password-reset', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ email: 'a@test.local' }),
    }));
  });
});

describe('PageResetPassword', () => {
  it('lien invalide', async () => {
    mockFetch({ status: 400 });
    renderReset();
    expect(await screen.findByText(/n’est plus valide/)).toBeInTheDocument();
  });

  it('refuse deux mots de passe différents sans appeler l’API', async () => {
    const fetch = mockFetch({ status: 204 });
    renderReset();
    await userEvent.type(await screen.findByLabelText('Nouveau mot de passe'), 'herisson-42');
    await userEvent.type(screen.getByLabelText('Confirmation du mot de passe'), 'autre-chose');
    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Les deux mots de passe ne correspondent pas.');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('affiche l’erreur du serveur puis le succès', async () => {
    mockFetch(
      { status: 204 },
      { status: 400, body: { error: 'Ce mot de passe est entièrement numérique.' } },
      { status: 204 },
    );
    renderReset();
    const pwd = await screen.findByLabelText('Nouveau mot de passe');
    const conf = screen.getByLabelText('Confirmation du mot de passe');
    await userEvent.type(pwd, '12345678');
    await userEvent.type(conf, '12345678');
    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('entièrement numérique');

    await userEvent.clear(pwd);
    await userEvent.clear(conf);
    await userEvent.type(pwd, 'herisson-42');
    await userEvent.type(conf, 'herisson-42');
    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }));
    await waitFor(() => expect(screen.getByText('Mot de passe réinitialisé')).toBeInTheDocument());
  });
});
