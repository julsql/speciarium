import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RetrospectiveView } from './Retrospective';
import type { RetrospectiveDto } from '../api/retrospective';

const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: i === 2 ? 3 : 0 }));

const base: RetrospectiveDto = {
  year: 2026,
  username: 'julsql',
  totalPhotos: 1,
  longestStreak: 1,
  currentStreak: 0,
  topLocations: [{ locationName: 'Provence', count: 1 }],
  topClasses: [{ className: 'Aves', count: 2 }],
  topCommonUser: { username: 'ami', commonSpeciesCount: 1, commonCountriesCount: 2 },
  photosPerMonth: months,
  shareToken: 'abcdefghijk',
};

function renderView(data: RetrospectiveDto, isOwner = true) {
  return render(<MemoryRouter><RetrospectiveView data={data} isOwner={isOwner} /></MemoryRouter>);
}

describe('RetrospectiveView', () => {
  it('accorde au singulier pour 0 et 1', () => {
    renderView(base);
    expect(screen.getByText('photo cette année')).toBeInTheDocument();
    expect(screen.getByText('semaine consécutive')).toBeInTheDocument();
    expect(screen.getByText("semaine d'affilée")).toBeInTheDocument();
    expect(screen.getByText('1 espèce · 2 pays en commun')).toBeInTheDocument();
  });

  it('accorde au pluriel à partir de 2', () => {
    renderView({ ...base, totalPhotos: 5, longestStreak: 4, currentStreak: 2 });
    expect(screen.getByText('photos cette année')).toBeInTheDocument();
    expect(screen.getByText('semaines consécutives')).toBeInTheDocument();
    expect(screen.getByText("semaines d'affilée")).toBeInTheDocument();
    const classes = screen.getByText('🦅 Classes préférées').parentElement!;
    expect(within(classes).getByText('2 photos')).toBeInTheDocument();
  });

  it('vue propriétaire : « vos » stats et bouton de partage', () => {
    renderView(base, true);
    expect(screen.getByText('VOTRE RÉCAP 2026')).toBeInTheDocument();
    expect(screen.getByText(/Découvrez vos statistiques naturalistes/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Partager mon Recap/ })).toBeInTheDocument();
  });

  it('vue partagée : « mes » stats, sans partage', () => {
    renderView({ ...base, shareToken: null }, false);
    expect(screen.getByText('LE RÉCAP 2026')).toBeInTheDocument();
    expect(screen.getByText(/Découvrez mes statistiques naturalistes/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Partager/ })).not.toBeInTheDocument();
  });

  it('masque les sections vides', () => {
    renderView({ ...base, totalPhotos: 0, topLocations: [], topClasses: [], topCommonUser: null });
    expect(screen.queryByText('📍 Lieux les plus photographiés')).not.toBeInTheDocument();
    expect(screen.queryByText('💞 La paire parfaite')).not.toBeInTheDocument();
    expect(screen.queryByText('📈 Activité mensuelle')).not.toBeInTheDocument();
  });
});

describe('RetrospectiveSkeleton', () => {
  it('annonce le chargement aux lecteurs d’écran, sans texte « chargement » visible', async () => {
    const { RetrospectiveSkeleton } = await import('./Retrospective');
    render(<RetrospectiveSkeleton />);
    expect(screen.getByRole('status', { name: /chargement/i })).toBeInTheDocument();
    expect(screen.queryByText(/chargement/i)).toBeNull();
  });
});
