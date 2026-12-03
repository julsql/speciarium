import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PageEspeces } from './Especes';
import { Species } from '../api/species';
import type { SpeciesRowDto } from '../types/api';

vi.mock('../api/species', () => ({ Species: { list: vi.fn(), get: vi.fn(), grouped: vi.fn() } }));
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => ({ dataVersion: 0 }) }));
vi.mock('../components/ResponsiveSidebar', () => ({ ResponsiveSidebar: () => null }));

const row = (id: number, latin: string) =>
  ({
    specieId: id, latinName: latin, frenchName: '', allPhotos: [],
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
