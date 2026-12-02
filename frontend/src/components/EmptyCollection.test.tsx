import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EmptyCollection, hasNoSearchCriteria } from './EmptyCollection';

describe('EmptyCollection', () => {
  it('ouvre le guide d’utilisation', async () => {
    render(<EmptyCollection />);
    expect(screen.getByRole('heading', { name: 'Votre collection est vide' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "Voir le guide d'utilisation" }));
    expect(screen.getByText(/Guide d'utilisation/i)).toBeInTheDocument();
  });

  it('distingue collection vide et recherche sans résultat', () => {
    expect(hasNoSearchCriteria({ search: '', country: '' })).toBe(true);
    expect(hasNoSearchCriteria({ country: 'France' })).toBe(false);
  });
});
