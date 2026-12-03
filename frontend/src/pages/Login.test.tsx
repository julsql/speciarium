import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageLogin } from './Login';
import { ApiError } from '../api/client';

const login = vi.fn();
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ login, demoLogin: vi.fn() }) }));

function submit() {
  render(<MemoryRouter><PageLogin /></MemoryRouter>);
  const inputs = document.querySelectorAll('input');
  fireEvent.change(inputs[0], { target: { value: 'jul' } });
  fireEvent.change(inputs[1], { target: { value: 'secret' } });
  fireEvent.submit(inputs[0].closest('form')!);
}

describe('PageLogin — messages d’erreur', () => {
  it('401 : identifiants invalides', async () => {
    login.mockRejectedValueOnce(new ApiError(401, { error: 'invalid_credentials' }));
    submit();
    expect(await screen.findByText('Identifiants invalides.')).toBeInTheDocument();
  });

  it('serveur injoignable : message distinct', async () => {
    login.mockRejectedValueOnce(new ApiError(404, null));
    submit();
    expect(await screen.findByText(/Connexion impossible pour le moment/)).toBeInTheDocument();
  });
});
