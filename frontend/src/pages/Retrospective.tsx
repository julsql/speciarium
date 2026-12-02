import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';
import { Retrospective, sharedPath, type RetrospectiveDto } from '../api/retrospective';
import { countLabel, frPlural } from '../lib/plural';
import { shareOrCopy } from '../lib/share';

export const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

const SHARE_FEEDBACK = {
  copied: 'Lien copié dans le presse-papiers !',
  failed: 'Copie impossible, voici ton lien : ',
} as const;

const card: CSSProperties = { background: Tokens.paperLight, height: '100%' };
const label: CSSProperties = {
  fontVariant: 'small-caps', letterSpacing: 1.2, fontSize: 15, color: Tokens.inkMuted, margin: 0,
};

function StatCard({ title, value, caption }: { title: string; value: ReactNode; caption: string }) {
  return (
    <DoubleFrame padding={18} style={card}>
      <h3 style={label}>{title}</h3>
      <div style={{ fontSize: 46, fontWeight: 600, lineHeight: 1.1, margin: '6px 0' }}>{value}</div>
      <div style={{ color: Tokens.inkSoft, fontStyle: 'italic' }}>{caption}</div>
    </DoubleFrame>
  );
}

function RankedList({ title, items }: { title: string; items: { name: string; count: number }[] }) {
  return (
    <DoubleFrame padding={18} style={card}>
      <h2 style={{ ...label, fontSize: 18, marginBottom: 10 }}>{title}</h2>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map((it, i) => (
          <li key={`${it.name}-${i}`} style={{
            display: 'flex', gap: 12, alignItems: 'baseline', padding: '6px 0',
            borderBottom: i < items.length - 1 ? `1px dotted ${Tokens.inkLight}` : 'none',
          }}>
            <span style={{ fontFamily: '"JetBrains Mono", monospace', color: Tokens.inkMuted, fontSize: 13 }}>
              #{i + 1}
            </span>
            <span style={{ flex: 1 }}>{it.name}</span>
            <span style={{ color: Tokens.inkSoft }}>{countLabel(it.count, 'photo')}</span>
          </li>
        ))}
      </ol>
    </DoubleFrame>
  );
}

function MonthlyChart({ months }: { months: RetrospectiveDto['photosPerMonth'] }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <DoubleFrame padding={18} style={card}>
      <h2 style={{ ...label, fontSize: 18, marginBottom: 12 }}>📈 Activité mensuelle</h2>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 170 }}>
        {months.map((m) => (
          <div key={m.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 12, color: Tokens.inkMuted }}>{m.count || ''}</span>
            <div
              title={`${MONTHS[m.month - 1]} : ${countLabel(m.count, 'photo')}`}
              style={{
                width: '100%', maxWidth: 36, height: Math.round((m.count / max) * 130),
                minHeight: m.count ? 2 : 0, background: Tokens.forest, opacity: 0.85,
              }}
            />
            <span style={{ fontSize: 12, color: Tokens.inkSoft }}>{MONTHS[m.month - 1].slice(0, 3)}</span>
          </div>
        ))}
      </div>
    </DoubleFrame>
  );
}

function ShareBlock({ data }: { data: RetrospectiveDto }) {
  const [feedback, setFeedback] = useState('');
  const url = `${window.location.origin}${sharedPath(data.shareToken!)}`;

  async function onShare() {
    setFeedback('');
    const outcome = await shareOrCopy({
      title: `Mon Recap ${data.year}`,
      text: `Découvre mon bilan ${data.year} sur Speciarium ! 🐦\n`
        + `${countLabel(data.totalPhotos, 'photo')}, ${countLabel(data.longestStreak, 'jour')} de streak... `
        + 'Es-tu meilleur que moi ?',
      url,
    });
    if (outcome === 'copied') setFeedback(SHARE_FEEDBACK.copied);
    if (outcome === 'failed') setFeedback(SHARE_FEEDBACK.failed + url);
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <button type="button" onClick={onShare} style={{
        padding: '10px 22px', background: Tokens.ink, color: Tokens.paperLight, border: 'none',
        fontFamily: 'inherit', fontSize: 17, cursor: 'pointer',
      }}>
        📤 Partager mon Recap
      </button>
      <p role="status" aria-live="polite" style={{ marginTop: 12, minHeight: '1.4em', color: Tokens.inkSoft }}>
        {feedback}
      </p>
    </div>
  );
}

export function RetrospectiveView({ data, isOwner }: { data: RetrospectiveDto; isOwner: boolean }) {
  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px 40px', display: 'grid', gap: 22 }}>
      <header style={{ textAlign: 'center' }}>
        <p style={{ ...label, fontSize: 16 }}>{isOwner ? 'VOTRE' : 'LE'} RÉCAP {data.year}</p>
        <h1 style={{ fontSize: 38, fontWeight: 500, margin: '6px 0' }}>
          🐦 L'année de {data.username} en photos
        </h1>
        <p style={{ fontStyle: 'italic', color: Tokens.inkSoft, margin: 0 }}>
          Découvrez {isOwner ? 'vos' : 'mes'} statistiques naturalistes de l'année
        </p>
      </header>
      <Divider />

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <StatCard title="📸 Photos ajoutées" value={data.totalPhotos}
          caption={`${frPlural(data.totalPhotos, 'photo')} cette année`} />
        <StatCard title="🔥 Meilleur streak" value={data.longestStreak}
          caption={`${frPlural(data.longestStreak, 'jour')} ${frPlural(data.longestStreak, 'consécutif')}`} />
        <StatCard title="🌱 Streak actuel" value={data.currentStreak}
          caption={`${frPlural(data.currentStreak, 'jour')} d'affilée`} />
      </section>

      {(data.topLocations.length > 0 || data.topClasses.length > 0) && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {data.topLocations.length > 0 && (
            <RankedList title="📍 Lieux les plus visités"
              items={data.topLocations.map((l) => ({ name: l.locationName, count: l.count }))} />
          )}
          {data.topClasses.length > 0 && (
            <RankedList title="🦅 Classes préférées"
              items={data.topClasses.map((c) => ({ name: c.className, count: c.count }))} />
          )}
        </section>
      )}

      {data.topCommonUser && (
        <DoubleFrame padding={18} style={card} accent={Tokens.oxblood}>
          <h3 style={label}>💞 La paire parfaite</h3>
          <div style={{ fontSize: 34, fontWeight: 600, margin: '6px 0' }}>@{data.topCommonUser.username}</div>
          <div style={{ color: Tokens.inkSoft, fontStyle: 'italic' }}>
            {countLabel(data.topCommonUser.commonSpeciesCount, 'espèce')}
            {' · '}
            {data.topCommonUser.commonCountriesCount} pays en commun
          </div>
        </DoubleFrame>
      )}

      {data.totalPhotos > 0 && <MonthlyChart months={data.photosPerMonth} />}

      {isOwner && data.shareToken && <ShareBlock data={data} />}
    </div>
  );
}

function Loading({ children }: { children: ReactNode }) {
  return <p style={{ textAlign: 'center', padding: 40, color: Tokens.inkMuted, fontStyle: 'italic' }}>{children}</p>;
}

/** Ma rétrospective (dans l'application). */
export function PageMyRecap() {
  const [data, setData] = useState<RetrospectiveDto | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    Retrospective.mine().then(setData).catch(() => setError(true));
  }, []);
  return (
    <div style={{ flex: 1, overflow: 'auto' }}>
      {error && <Loading>Impossible de charger le récap.</Loading>}
      {!error && !data && <Loading>chargement…</Loading>}
      {data && <RetrospectiveView data={data} isOwner />}
    </div>
  );
}

/** Rétrospective publique partagée par lien (aucun compte requis). */
export function PageSharedRecap() {
  const { token = '' } = useParams();
  const [data, setData] = useState<RetrospectiveDto | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    Retrospective.shared(token).then(setData).catch(() => setNotFound(true));
    return () => robots.remove();
  }, [token]);

  return (
    <Paper style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ padding: '14px 24px', borderBottom: `1px solid ${Tokens.inkLight}` }}>
        <Link to="/" style={{ textDecoration: 'none' }}><Logo size="sm" /></Link>
      </div>
      {notFound && <Loading>Ce récap n'existe pas ou son lien a été renouvelé.</Loading>}
      {!notFound && !data && <Loading>chargement…</Loading>}
      {data && <RetrospectiveView data={data} isOwner={false} />}
    </Paper>
  );
}
