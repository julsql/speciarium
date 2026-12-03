import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Paper } from './components/atoms';
import { Header } from './components/Header';
import { UploadIndicator } from './components/UploadIndicator';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { BackgroundUploadProvider } from './hooks/useBackgroundUpload';
import { PageLogin } from './pages/Login';
import { PageSignup } from './pages/Signup';
import { PageEspeces } from './pages/Especes';
import { PagePhotos } from './pages/Photos';
import { PageCarte } from './pages/Carte';
import { PageProfil } from './pages/Profil';
import { Tokens } from './design/tokens';
import { PageMyRecap, PageSharedRecap } from './pages/Retrospective';
import { RetrospectiveBanner } from './components/RetrospectiveBanner';
import { useRetrospectiveSeason } from './hooks/useRetrospectiveSeason';
import { Landing } from './pages/Landing';
import { PageForgotPassword, PageResetPassword } from './pages/PasswordReset';
import { pageForPath } from './seo/pages';
import { applyThemeMode, themeMode } from './design/themes';
import { useEffect } from 'react';
import { appPageTitle } from './lib/documentTitle';

function Shell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const season = useRetrospectiveSeason();
  const { pathname } = useLocation();
  return (
    <Paper style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header user={user} />
      {season?.inSeason && pathname !== '/recap' && <RetrospectiveBanner year={season.year} />}
      <div style={{
        flex: 1, display: 'flex', minHeight: 0, minWidth: 0,
        overflow: 'hidden', position: 'relative',
      }}>{children}</div>
      <UploadIndicator />
    </Paper>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  const { t } = useTranslation();
  if (loading) {
    return (
      <Paper style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: Tokens.inkMuted, fontStyle: 'italic' }}>{t('loading')}</span>
      </Paper>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  return <Shell>{children}</Shell>;
}

/** Accueil : landing publique, ou l'application si une session est ouverte. */
function LandingRoute() {
  const { user, demo } = useAuth();
  const navigate = useNavigate();
  if (user) return <Navigate to="/especes" replace />;
  return <Landing onDemo={() => demo().then(() => navigate('/especes'))} />;
}

/** Applique le thème (clair / sombre) choisi par l'utilisateur connecté. */
function ThemeSync() {
  const { user } = useAuth();
  useEffect(() => {
    if (user) applyThemeMode(themeMode(user.themeName));
  }, [user]);
  return null;
}

/** Titre de l'onglet aligné sur les métadonnées SEO des pages publiques. */
function DocumentTitle() {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation('layout');
  useEffect(() => {
    document.title = appPageTitle(pathname, t) ?? pageForPath(pathname)?.title ?? 'Speciarium';
  }, [pathname, t, i18n.language]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <BackgroundUploadProvider>
        <DocumentTitle />
        <ThemeSync />
        <Routes>
          <Route path="/" element={<LandingRoute />} />
          <Route path="/login" element={<PageLogin />} />
          <Route path="/signup" element={<PageSignup />} />
          <Route path="/forgot-password" element={<PageForgotPassword />} />
          <Route path="/reset-password/:uid/:token" element={<PageResetPassword />} />
          <Route path="/especes" element={<RequireAuth><PageEspeces /></RequireAuth>} />
          <Route path="/photos" element={<RequireAuth><PagePhotos /></RequireAuth>} />
          <Route path="/carte" element={<RequireAuth><PageCarte /></RequireAuth>} />
          <Route path="/profil" element={<RequireAuth><PageProfil /></RequireAuth>} />
          <Route path="/recap" element={<RequireAuth><PageMyRecap /></RequireAuth>} />
          <Route path="/profile/retrospective/:token" element={<PageSharedRecap />} />
          <Route path="*" element={<Navigate to="/especes" replace />} />
        </Routes>
      </BackgroundUploadProvider>
    </AuthProvider>
  );
}
