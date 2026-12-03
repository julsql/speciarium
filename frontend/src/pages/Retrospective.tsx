import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';
import { Retrospective, sharedPath, type RetrospectiveDto } from '../api/retrospective';
import { shareOrCopy } from '../lib/share';
import { SkeletonBlock } from '../components/Skeleton';

const monthFormat = new Intl.DateTimeFormat('fr', { month: 'long', timeZone: 'UTC' });

/** Noms des mois (« janvier » … « décembre »). */
export const MONTHS = Array.from({ length: 12 }, (_, i) =>
  monthFormat.format(new Date(Date.UTC(2000, i, 1))));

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
  const { t } = useTranslation(['retrospective', 'common']);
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
            <span style={{ color: Tokens.inkSoft }}>{t('common:count.photo', { count: it.count })}</span>
          </li>
        ))}
      </ol>
    </DoubleFrame>
  );
}

function MonthlyChart({ months }: { months: RetrospectiveDto['photosPerMonth'] }) {
  const { t } = useTranslation(['retrospective', 'common']);
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <DoubleFrame padding={18} style={card}>
      <h2 style={{ ...label, fontSize: 18, marginBottom: 12 }}>{t('monthly.title')}</h2>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 170 }}>
        {months.map((m) => (
          <div key={m.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 12, color: Tokens.inkMuted }}>{m.count || ''}</span>
            <div
              title={t('monthly.bar', {
                month: MONTHS[m.month - 1],
                photos: t('common:count.photo', { count: m.count }),
              })}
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
  const { t } = useTranslation(['retrospective', 'common']);
  const [feedback, setFeedback] = useState('');
  const url = `${window.location.origin}${sharedPath(data.shareToken!)}`;

  async function onShare() {
    setFeedback('');
    const outcome = await shareOrCopy({
      title: t('share.title', { year: data.year }),
      text: t('share.text', {
        year: data.year,
        photos: t('common:count.photo', { count: data.totalPhotos }),
        weeks: t('common:count.week', { count: data.longestStreak }),
      }),
      url,
    });
    if (outcome === 'copied') setFeedback(t('share.copied'));
    if (outcome === 'failed') setFeedback(t('share.failed', { url }));
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <button type="button" onClick={onShare} style={{
        padding: '10px 22px', background: Tokens.ink, color: Tokens.paperLight, border: 'none',
        fontFamily: 'inherit', fontSize: 17, cursor: 'pointer',
      }}>
        {t('share.button')}
      </button>
      <p role="status" aria-live="polite" style={{ marginTop: 12, minHeight: '1.4em', color: Tokens.inkSoft }}>
        {feedback}
      </p>
    </div>
  );
}

export function RetrospectiveView({ data, isOwner }: { data: RetrospectiveDto; isOwner: boolean }) {
  const { t } = useTranslation(['retrospective', 'common']);
  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px 40px', display: 'grid', gap: 22 }}>
      <header style={{ textAlign: 'center' }}>
        <p style={{ ...label, fontSize: 16 }}>{t(isOwner ? 'header.kickerOwner' : 'header.kickerShared', { year: data.year })}</p>
        <h1 style={{ fontSize: 38, fontWeight: 500, margin: '6px 0' }}>
          {t('header.title', { username: data.username })}
        </h1>
        <p style={{ fontStyle: 'italic', color: Tokens.inkSoft, margin: 0 }}>
          {t(isOwner ? 'header.subtitleOwner' : 'header.subtitleShared')}
        </p>
      </header>
      <Divider />

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <StatCard title={t('stats.photos.title')} value={data.totalPhotos}
          caption={t('stats.photos.caption', { count: data.totalPhotos })} />
        <StatCard title={t('stats.longestStreak.title')} value={data.longestStreak}
          caption={t('stats.longestStreak.caption', { count: data.longestStreak })} />
        <StatCard title={t('stats.currentStreak.title')} value={data.currentStreak}
          caption={t('stats.currentStreak.caption', { count: data.currentStreak })} />
      </section>

      {(data.topLocations.length > 0 || data.topClasses.length > 0) && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {data.topLocations.length > 0 && (
            <RankedList title={t('topLocations')}
              items={data.topLocations.map((l) => ({ name: l.locationName, count: l.count }))} />
          )}
          {data.topClasses.length > 0 && (
            <RankedList title={t('topClasses')}
              items={data.topClasses.map((c) => ({ name: c.className, count: c.count }))} />
          )}
        </section>
      )}

      {data.topCommonUser && (
        <DoubleFrame padding={18} style={card} accent={Tokens.oxblood}>
          <h3 style={label}>{t('perfectPair.title')}</h3>
          <div style={{ fontSize: 34, fontWeight: 600, margin: '6px 0' }}>@{data.topCommonUser.username}</div>
          <div style={{ color: Tokens.inkSoft, fontStyle: 'italic' }}>
            {t('perfectPair.common', {
              count: data.topCommonUser.commonCountriesCount,
              species: t('common:count.species', { count: data.topCommonUser.commonSpeciesCount }),
            })}
          </div>
        </DoubleFrame>
      )}

      {data.totalPhotos > 0 && <MonthlyChart months={data.photosPerMonth} />}

      {isOwner && data.shareToken && <ShareBlock data={data} />}
    </div>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <p style={{ textAlign: 'center', padding: 40, color: Tokens.inkMuted, fontStyle: 'italic' }}>{children}</p>;
}

/** Squelette du récap : même mise en page que la vue chargée. */
export function RetrospectiveSkeleton() {
  const { t } = useTranslation('common');
  const frame: CSSProperties = { ...card, display: 'grid', gap: 10 };
  return (
    <div role="status" aria-label={t('loading')} style={{
      maxWidth: 960, margin: '0 auto', padding: '28px 20px 40px', display: 'grid', gap: 22,
    }}>
      <header style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
        <SkeletonBlock w={180} h={14} />
        <SkeletonBlock w="min(420px, 80%)" h={36} />
        <SkeletonBlock w="min(300px, 60%)" h={14} />
      </header>
      <Divider />
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        {[0, 1, 2].map((i) => (
          <DoubleFrame key={i} padding={18} style={frame}>
            <SkeletonBlock w="55%" h={12} />
            <SkeletonBlock w={70} h={44} />
            <SkeletonBlock w="70%" h={12} />
          </DoubleFrame>
        ))}
      </section>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {[0, 1].map((i) => (
          <DoubleFrame key={i} padding={18} style={frame}>
            <SkeletonBlock w="40%" h={12} />
            {['80%', '65%', '72%', '50%', '60%'].map((w, j) => <SkeletonBlock key={j} w={w} h={14} />)}
          </DoubleFrame>
        ))}
      </section>
      <DoubleFrame padding={18} style={frame}>
        <SkeletonBlock w="30%" h={12} />
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140 }}>
          {[40, 70, 55, 90, 30, 65, 80, 45, 60, 35, 75, 50].map((h, i) => (
            <SkeletonBlock key={i} w="100%" h={`${h}%`} />
          ))}
        </div>
      </DoubleFrame>
    </div>
  );
}

/** Ma rétrospective (dans l'application). */
export function PageMyRecap() {
  const { t } = useTranslation(['retrospective', 'common']);
  const [data, setData] = useState<RetrospectiveDto | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    Retrospective.mine().then(setData).catch(() => setError(true));
  }, []);
  return (
    <div style={{ flex: 1, overflow: 'auto' }}>
      {error && <Message>{t('loadError')}</Message>}
      {!error && !data && <RetrospectiveSkeleton />}
      {data && <RetrospectiveView data={data} isOwner />}
    </div>
  );
}

/** Rétrospective publique partagée par lien (aucun compte requis). */
export function PageSharedRecap() {
  const { t } = useTranslation(['retrospective', 'common']);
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
      {notFound && <Message>{t('notFound')}</Message>}
      {!notFound && !data && <RetrospectiveSkeleton />}
      {data && <RetrospectiveView data={data} isOwner={false} />}
    </Paper>
  );
}
