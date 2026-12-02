import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CollectionsPanel, NOT_EMPTY_ALERT } from './CollectionsPanel';
import { Collections } from '../api/collections';
import type { CollectionDto } from '../types/api';

vi.mock('../api/collections', () => ({
  Collections: {
    create: vi.fn(), rename: vi.fn(), share: vi.fn(), remove: vi.fn(), removeMember: vi.fn(),
  },
}));

const col = (over: Partial<CollectionDto>): CollectionDto => ({
  id: 1, title: 'Oiseaux', ownerId: 7, ownerUsername: 'moi', createdAt: '2026-01-01',
  photoCount: 0, speciesCount: 1, members: [], ...over,
});

function renderPanel(collections: CollectionDto[], props: Partial<Parameters<typeof CollectionsPanel>[0]> = {}) {
  const onChange = vi.fn();
  render(<CollectionsPanel collections={collections} currentId={1} ownerId={7}
    onChange={onChange} onSelect={vi.fn()} {...props} />);
  return { onChange };
}

describe('CollectionsPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accorde les compteurs et liste les spectateurs', () => {
    renderPanel([col({ speciesCount: 1, photoCount: 3, members: ['ami'] })]);
    expect(screen.getByText('1 espèce · 3 photos')).toBeInTheDocument();
    expect(screen.getByText('@ami')).toBeInTheDocument();
  });

  it('affiche le message d’erreur de l’API', async () => {
    vi.mocked(Collections.create).mockRejectedValue({
      payload: { error: 'title_taken', message: 'Vous avez déjà une collection avec ce titre.' },
    });
    vi.spyOn(window, 'prompt').mockReturnValue('Oiseaux');
    renderPanel([col({})]);
    await userEvent.click(screen.getByRole('button', { name: '+ nouvelle collection' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vous avez déjà une collection avec ce titre.');
  });

  it('refuse la suppression d’une collection non vide avec l’explication', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderPanel([col({ photoCount: 2 })]);
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(alert).toHaveBeenCalledWith(NOT_EMPTY_ALERT);
    expect(Collections.remove).not.toHaveBeenCalled();
  });

  it('retire un spectateur après confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(Collections.removeMember).mockResolvedValue(undefined);
    const { onChange } = renderPanel([col({ members: ['ami'] })]);
    await userEvent.click(screen.getByRole('button', { name: 'Retirer @ami' }));
    expect(Collections.removeMember).toHaveBeenCalledWith(1, 'ami');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
  });

  it('compte témoin : aucune action de modification', () => {
    renderPanel([col({})], { readOnly: true });
    expect(screen.queryByRole('button', { name: '+ nouvelle collection' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renommer' })).not.toBeInTheDocument();
  });
});
