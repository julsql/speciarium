import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UploadStatus } from '../api/uploads';
import type { UploadState } from '../hooks/useBackgroundUpload';
import { UploadIndicator } from './UploadIndicator';

const hook = {
  state: { stage: 'idle', current: 0, total: 0, collectionId: null } as UploadState,
  busy: false,
  pickFolder: vi.fn(),
  confirm: vi.fn(),
  cancel: vi.fn(),
  cancelUpload: vi.fn().mockResolvedValue(undefined),
  reset: vi.fn(),
  dataVersion: 0,
};
vi.mock('../hooks/useBackgroundUpload', () => ({ useBackgroundUpload: () => hook }));

const status = (s: Partial<UploadStatus>): UploadStatus => ({
  uploadId: 'u', collectionId: 1, status: 'done', total: 10, processed: 10,
  added: 0, changed: 0, deleted: 0, failed: 0, errors: [], ...s,
});

function renderWith(state: Partial<UploadState>) {
  hook.state = { stage: 'idle', current: 0, total: 0, collectionId: 1, ...state };
  return render(<UploadIndicator />);
}

describe('UploadIndicator', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ne rend rien au repos', () => {
    const { container } = renderWith({ stage: 'idle' });
    expect(container).toBeEmptyDOMElement();
  });

  it('affiche la progression de l’envoi par lot', () => {
    renderWith({ stage: 'uploading', phase: 'sending', current: 3, total: 60, batches: { sent: 1, total: 3 } });
    expect(screen.getByText('3/60')).toBeInTheDocument();
    expect(screen.getByText('envoi du lot 2 sur 3')).toBeInTheDocument();
  });

  it('affiche la finalisation côté serveur', () => {
    renderWith({ stage: 'uploading', phase: 'processing', status: status({ status: 'finalizing' }) });
    expect(screen.getByText('finalisation')).toBeInTheDocument();
  });

  it('accorde les compteurs du résumé de confirmation', () => {
    renderWith({ stage: 'confirm', pending: { summary: { added: 1, changed: 2, removed: 0 }, rootCount: 3 } });
    expect(screen.getByText('Voulez-vous ajouter 1 nouvelle photo et modifier 2 photos ?')).toBeInTheDocument();
    expect(screen.getByText('3 images à la racine ignorées (sous-dossier requis).')).toBeInTheDocument();
  });

  it('affiche les compteurs finaux au singulier et au pluriel', () => {
    renderWith({ stage: 'done', status: status({ added: 1, changed: 2, deleted: 1_000_000 }) });
    expect(screen.getByText('1 photo ajoutée')).toBeInTheDocument();
    expect(screen.getByText('2 photos modifiées')).toBeInTheDocument();
    expect(screen.getByText('1000000 de photos supprimées')).toBeInTheDocument();
    expect(screen.queryByText(/en échec/)).not.toBeInTheDocument();
  });

  it('liste les échecs serveur et navigateur dans un bloc dépliable', async () => {
    renderWith({
      stage: 'done',
      status: status({ added: 7, failed: 1, errors: [{ path: 'France/a 1.jpg', message: 'Image illisible' }] }),
      clientErrors: [{ path: 'France/b 2.jpg', message: 'image illisible' }],
    });
    const summary = screen.getByText('2 images en échec');
    await userEvent.click(summary);
    expect(screen.getByText('France/a 1.jpg : Image illisible')).toBeVisible();
    expect(screen.getByText('France/b 2.jpg : image illisible')).toBeInTheDocument();
  });

  it('accorde un échec unique au singulier', () => {
    renderWith({ stage: 'error', error: 'boom', status: status({ status: 'failed', failed: 1 }) });
    expect(screen.getByText('boom')).toBeInTheDocument();
    expect(screen.getByText('1 image en échec')).toBeInTheDocument();
  });

  it('propose de réimporter le dossier après une interruption', async () => {
    renderWith({ stage: 'uploading', phase: 'sending', interrupted: true, collectionId: 7, current: 4, total: 9 });
    expect(screen.getByText(/seules les photos manquantes seront envoyées/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Réimporter le dossier' }));
    expect(hook.pickFolder).toHaveBeenCalledWith(7);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(hook.reset).toHaveBeenCalled();
  });

  it('ferme le toast final via le bouton', async () => {
    renderWith({ stage: 'done', status: status({ added: 2 }) });
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(hook.reset).toHaveBeenCalled();
  });

  it('demande une confirmation en ligne avant d’annuler l’import', async () => {
    renderWith({ stage: 'uploading', phase: 'sending', current: 3, total: 60, batches: { sent: 1, total: 3 } });
    await userEvent.click(screen.getByRole('button', { name: 'Annuler l’import'.replace('’', "'") }));
    expect(screen.getByText('Annuler l\'import ? Les photos déjà envoyées seront retirées.')).toBeInTheDocument();
    expect(hook.cancelUpload).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Non' }));
    expect(screen.queryByText(/Les photos déjà envoyées/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "Annuler l'import" }));
    await userEvent.click(screen.getByRole('button', { name: 'Oui' }));
    expect(hook.cancelUpload).toHaveBeenCalledTimes(1);
  });

  it('propose l’annulation pendant l’analyse et le traitement serveur, pas pendant la finalisation', () => {
    const { unmount } = renderWith({ stage: 'scanning', phase: 'analysing', current: 1, total: 5 });
    expect(screen.getByRole('button', { name: "Annuler l'import" })).toBeInTheDocument();
    unmount();
    const processing = renderWith({
      stage: 'uploading', phase: 'processing', status: status({ status: 'finalizing', processed: 4 }),
    });
    expect(screen.getByRole('button', { name: "Annuler l'import" })).toBeInTheDocument();
    processing.unmount();
    renderWith({ stage: 'uploading', phase: 'processing', status: status({ status: 'finalizing' }) });
    expect(screen.queryByRole('button', { name: "Annuler l'import" })).not.toBeInTheDocument();
  });

  it('propose l’annulation d’une session reprise interrompue', () => {
    renderWith({
      stage: 'uploading', phase: 'sending', interrupted: true, status: status({ status: 'running', processed: 2 }),
    });
    expect(screen.getByRole('button', { name: "Annuler l'import" })).toBeInTheDocument();
  });

  it('affiche l’annulation en cours puis le refus si trop tard', () => {
    const { unmount } = renderWith({ stage: 'uploading', phase: 'sending', cancelling: true });
    expect(screen.getByText('Annulation en cours…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Annuler l'import" })).not.toBeInTheDocument();
    unmount();
    renderWith({
      stage: 'uploading', phase: 'processing', status: status({ status: 'finalizing' }),
      cancelError: 'Trop tard pour annuler : l\'import est en cours de finalisation.',
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Trop tard pour annuler');
  });

  it('confirme l’annulation par un toast', async () => {
    renderWith({ stage: 'cancelled' });
    expect(screen.getByText('Import annulé : aucune modification n\'a été appliquée.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(hook.reset).toHaveBeenCalled();
  });

  it('le bouton du résumé de confirmation annule l’import', async () => {
    renderWith({ stage: 'confirm', pending: { summary: { added: 1, changed: 0, removed: 0 }, rootCount: 0 } });
    await userEvent.click(screen.getByRole('button', { name: "Annuler l'import" }));
    expect(hook.cancelUpload).toHaveBeenCalled();
  });
});
