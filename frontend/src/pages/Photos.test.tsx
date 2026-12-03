import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PagePhotos } from './Photos';
import { Photos } from '../api/photos';
import { Species } from '../api/species';
import type { PhotoDto } from '../types/api';

vi.mock('../api/photos', () => ({ Photos: { list: vi.fn(), peekList: vi.fn() } }));
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => ({ dataVersion: 0 }) }));
vi.mock('../components/ResponsiveSidebar', () => ({ ResponsiveSidebar: () => null }));
vi.mock('../api/species', () => ({ Species: { grouped: vi.fn(), peekGrouped: vi.fn() } }));
vi.mock('../api/collections', () => ({ Collections: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1, currentCollectionId: 1 } }) }));

const photo = (id: number, speciesId: number): PhotoDto => ({ id, speciesId, latinName: `Sp ${speciesId}` } as unknown as PhotoDto);

function renderWith(items: PhotoDto[]) {
  vi.mocked(Photos.list).mockResolvedValue({ items, total: items.length, page: 1, per_page: 2000 } as never);
  return render(<MemoryRouter><PagePhotos /></MemoryRouter>);
}

describe('PagePhotos — sous-titre', () => {
  it('singulier pour 0', async () => {
    renderWith([]);
    expect(await screen.findByText('0 photographie sur 0 espèce')).toBeInTheDocument();
  });

  it('singulier pour 1, pluriel au-delà', async () => {
    renderWith([photo(1, 10), photo(2, 11)]);
    expect(await screen.findByText(/^2 photographies sur 2 espèces$/)).toBeInTheDocument();
  });
});

describe('PagePhotos — grouper par', () => {
  it('affiche les statistiques des photos (count=photos) au lieu de la galerie', async () => {
    vi.mocked(Species.grouped).mockResolvedValue({
      columns: [{ id: 1, label: 'Ma collection', total: 3 }],
      rows: [{ name: 'France', collection_1: 2 }, { name: 'Espagne', collection_1: 1 }],
    } as never);
    render(<MemoryRouter initialEntries={['/photos?group_by=Pays']}><PagePhotos /></MemoryRouter>);

    expect(await screen.findByText('France')).toBeInTheDocument();
    expect(screen.getByText('Total (photos)')).toBeInTheDocument();
    expect(vi.mocked(Species.grouped).mock.calls[0][0]).toBe('Pays');
    expect(vi.mocked(Species.grouped).mock.calls[0][3]).toBe('photos');
    expect(Photos.list).not.toHaveBeenCalledWith(expect.objectContaining({ group_by: 'Pays' }));
  });
});

describe('PagePhotos — cache entre onglets', () => {
  it('données déjà chargées : affichées sans nouvel appel ni squelette', () => {
    vi.mocked(Photos.list).mockClear();
    vi.mocked(Photos.peekList).mockReturnValue(
      { items: [photo(1, 10)], total: 1, page: 1, per_page: 1 } as never);
    render(<MemoryRouter><PagePhotos /></MemoryRouter>);
    expect(screen.getByText(/^1 photographie sur 1 espèce$/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(Photos.list).not.toHaveBeenCalled();
    vi.mocked(Photos.peekList).mockReturnValue(undefined);
  });
});
