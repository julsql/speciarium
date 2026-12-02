import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PagePhotos } from './Photos';
import { Photos } from '../api/photos';
import type { PhotoDto } from '../types/api';

vi.mock('../api/photos', () => ({ Photos: { list: vi.fn() } }));
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => ({ dataVersion: 0 }) }));
vi.mock('../components/ResponsiveSidebar', () => ({ ResponsiveSidebar: () => null }));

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
