import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PagePhotos } from '../pages/Photos';
import { Photos } from '../api/photos';

vi.mock('../api/photos', () => ({ Photos: { list: vi.fn(), peekList: vi.fn() } }));
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => ({ dataVersion: 0 }) }));
vi.mock('./ResponsiveSidebar', () => ({ ResponsiveSidebar: () => null }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1, currentCollectionId: 1 } }) }));

describe('Mes photos — chargement', () => {
  it('squelette pendant le chargement, jamais « aucune photo » avant la réponse', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(Photos.list).mockReturnValue(new Promise((r) => { resolve = r; }) as never);
    render(<MemoryRouter><PagePhotos /></MemoryRouter>);

    expect(screen.getByRole('status', { name: /chargement/i })).toBeInTheDocument();
    expect(screen.queryByText(/Aucune photo/i)).toBeNull();

    resolve({ items: [], total: 0, page: 1, per_page: 0 });
    expect(await screen.findByText(/Aucune photo/i)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
