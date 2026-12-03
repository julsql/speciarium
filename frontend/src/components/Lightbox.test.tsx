import { fireEvent, render, screen } from '@testing-library/react';
import { Lightbox } from './Lightbox';
import { PhotoGrid } from './PhotoThumb';
import type { PhotoSummary } from '../types/api';

vi.mock('./MiniLocator', () => ({ MiniLocator: () => null }));

const photo = (id: number, pinned = false) => ({
  id, thumbnail: `/t${id}.jpg`, photo: `/p${id}.jpg`, year: 2024, date: '2024-05-01',
  country: 'France', region: '', continent: 'Europe', details: '', latitude: null, longitude: null,
  numberPicture: '', pinned,
} as PhotoSummary);

describe('Lightbox — épingle', () => {
  const data = (p: PhotoSummary) => ({ items: [{ photo: p, latin: 'Alpha alpha' }], index: 0 });

  it('bouton Épingler qui renvoie la photo affichée', () => {
    const onTogglePin = vi.fn();
    render(<Lightbox open data={data(photo(5))} onClose={vi.fn()} onChange={vi.fn()} onTogglePin={onTogglePin} />);
    fireEvent.click(screen.getByRole('button', { name: /Épingler/ }));
    expect(onTogglePin).toHaveBeenCalledWith(expect.objectContaining({ id: 5 }));
  });

  it('photo épinglée : bouton enfoncé', () => {
    render(<Lightbox open data={data(photo(5, true))} onClose={vi.fn()} onChange={vi.fn()} onTogglePin={vi.fn()} />);
    expect(screen.getByRole('button', { name: "Retirer l'épingle" })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pas de bouton sans droit d’épingler', () => {
    render(<Lightbox open data={data(photo(5))} onClose={vi.fn()} onChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Épingler/ })).toBeNull();
  });
});

describe('PhotoGrid — année', () => {
  it('affiche l’année sur chaque vignette', () => {
    render(<PhotoGrid photos={[photo(1), { ...photo(2), year: 2019 }]} onOpen={vi.fn()} />);
    expect(screen.getByText('2024')).toBeInTheDocument();
    expect(screen.getByText('2019')).toBeInTheDocument();
  });
});
