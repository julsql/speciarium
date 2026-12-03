import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageEspeces } from './Especes';
import { Species } from '../api/species';
import { Photos } from '../api/photos';
import type { SpeciesRowDto } from '../types/api';

vi.mock('../api/species', () => ({ Species: { list: vi.fn(), get: vi.fn(), grouped: vi.fn(), peekList: vi.fn(), peekGrouped: vi.fn() } }));
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => ({ dataVersion: 0 }) }));
vi.mock('../components/ResponsiveSidebar', () => ({ ResponsiveSidebar: () => null }));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 7, isDemo: false, currentCollectionId: 1 } }),
}));
vi.mock('../api/collections', () => ({
  Collections: { list: vi.fn().mockResolvedValue([{ id: 1, ownerId: 7, title: 'Moi' }]) },
}));
vi.mock('../api/photos', () => ({ Photos: { pin: vi.fn(), unpin: vi.fn() } }));

const row = (id: number, latin: string, allPhotos: unknown[] = []) =>
  ({
    specieId: id, latinName: latin, frenchName: '', allPhotos,
    continents: [], countries: [], regions: [], numberPicture: 0, minYear: null,
  } as unknown as SpeciesRowDto);

async function renderPage() {
  vi.mocked(Species.list).mockResolvedValue(
    { items: [row(1, 'Alpha alpha'), row(2, 'Beta beta')], total: 2, page: 1, per_page: 25 } as never,
  );
  render(<MemoryRouter initialEntries={['/especes']}><PageEspeces /></MemoryRouter>);
  return screen.findByText('Alpha alpha');
}

const closeButton = () => screen.queryByRole('button', { name: 'Fermer le panneau' });

describe('PageEspeces — panneau de détails', () => {
  it('fermé par défaut : aucune espèce sélectionnée', async () => {
    await renderPage();
    expect(closeButton()).toBeNull();
  });

  it('s’ouvre au clic sur une ligne et se referme au second clic', async () => {
    const cell = await renderPage();
    fireEvent.click(cell);
    expect(closeButton()).toBeInTheDocument();
    fireEvent.click(cell);
    expect(closeButton()).toBeNull();
  });

  it('se ferme avec la croix', async () => {
    fireEvent.click(await renderPage());
    fireEvent.click(closeButton()!);
    expect(closeButton()).toBeNull();
  });
});

describe('PageEspeces — tri par colonne', () => {
  const lastQuery = () => vi.mocked(Species.list).mock.lastCall?.[0];

  it('clic : croissant, puis décroissant, puis tri retiré', async () => {
    await renderPage();
    const header = screen.getByRole('columnheader', { name: /^ordre/i });

    fireEvent.click(header);
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'order_field', direction: 'asc' }));
    expect(header).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(header);
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'order_field', direction: 'desc' }));
    expect(header).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(header);
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'latin_name', direction: 'asc' }));
    expect(header).not.toHaveAttribute('aria-sort');
  });
});

describe('PageEspeces — épingler une photo', () => {
  it('le propriétaire épingle une photo depuis le panneau', async () => {
    const photos = [10, 11].map((id) => ({ id, thumbnail: `/t${id}.jpg`, photo: `/p${id}.jpg`, pinned: false }));
    vi.mocked(Species.list).mockResolvedValue(
      { items: [row(1, 'Alpha alpha', photos)], total: 1, page: 1, per_page: 25 } as never,
    );
    vi.mocked(Photos.pin).mockResolvedValue(undefined);
    render(<MemoryRouter initialEntries={['/especes']}><PageEspeces /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Alpha alpha'));

    const pins = await screen.findAllByRole('button', { name: /Épingler/ });
    fireEvent.click(pins[1]);
    expect(Photos.pin).toHaveBeenCalledWith(11);
    expect(await screen.findByRole('button', { name: "Retirer l'épingle" })).toHaveAttribute('aria-pressed', 'true');
  });
});
