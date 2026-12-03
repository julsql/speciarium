import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Tokens, alpha } from '../design/tokens';
import { useRetrospectiveSeason } from '../hooks/useRetrospectiveSeason';
import { CornerFlourish, InkButton } from '../components/atoms';
import { Collections } from '../api/collections';
import { apiErrorCode, apiErrorMessage } from '../api/client';
import { CollectionsPanel } from '../components/CollectionsPanel';
import { Themes, MapTiles } from '../api/themes';
import { topEntries } from '../lib/ranking';
import { labelOf, MAP_TILES_LABELS, THEME_LABELS } from '../design/themes';
import { Profile } from '../api/profile';
import { Species } from '../api/species';
import { Photos } from '../api/photos';
import { useAuth } from '../hooks/useAuth';
import { useBackgroundUpload } from '../hooks/useBackgroundUpload';
import { useViewport } from '../hooks/useViewport';
import { fetchAllPages, PHOTO_PAGE_MAX, SPECIES_PAGE_MAX } from '../lib/fetchAll';
import type {
  CollectionDto, MapTilesDto, PhotoDto, SpeciesRowDto, ThemeDto, UploadHistoryDto,
} from '../types/api';

/** Nombre de classes affichées avant « Voir tout ». */
const CLASS_PREVIEW = 5;
/** Nombre d'imports affichés avant « Voir tout » (l'API renvoie 3 mois d'historique). */
const UPLOAD_PREVIEW = 5;

export function PageProfil() {
  const { t } = useTranslation(['profil', 'common']);
  const { user, refresh, logout } = useAuth();
  const { dataVersion } = useBackgroundUpload();
  const { isCompact, isMobile } = useViewport();
  const navigate = useNavigate();
  const season = useRetrospectiveSeason();
  const [collections, setCollections] = useState<CollectionDto[]>([]);
  const [themes, setThemes] = useState<ThemeDto[]>([]);
  const [mapTiles, setMapTiles] = useState<MapTilesDto[]>([]);
  const [uploads, setUploads] = useState<UploadHistoryDto[]>([]);
  const [species, setSpecies] = useState<SpeciesRowDto[]>([]);
  const [photos, setPhotos] = useState<PhotoDto[]>([]);

  useEffect(() => {
    Collections.list().then(setCollections);
    Themes.list().then(setThemes);
    MapTiles.list().then(setMapTiles);
    Profile.uploads().then(setUploads);
    fetchAllPages((page, per_page) => Species.list({ page, per_page }), SPECIES_PAGE_MAX).then(setSpecies);
    fetchAllPages((page, per_page) => Photos.list({ page, per_page }), PHOTO_PAGE_MAX).then(setPhotos);
  }, [dataVersion]);

  const stats = useMemo(() => {
    const countries = new Set(photos.map((p) => p.country).filter(Boolean));
    return {
      species: species.length,
      photos: photos.length,
      countries: countries.size,
    };
  }, [photos, species]);

  const classStats = useMemo(() => {
    const map: Record<string, number> = {};
    species.forEach((s) => {
      const key = s.classField || t('classes.unclassified');
      map[key] = (map[key] ?? 0) + 1;
    });
    return map;
  }, [species, t]);
  const maxClass = Math.max(1, ...Object.values(classStats));
  const [showAllClasses, setShowAllClasses] = useState(false);
  const [showAllUploads, setShowAllUploads] = useState(false);
  const visibleUploads = showAllUploads ? uploads : uploads.slice(0, UPLOAD_PREVIEW);

  // "Membre depuis" approximée par la création de la plus ancienne collection
  const memberSince = useMemo(() => {
    if (collections.length === 0) return null;
    const dates = collections.map((c) => new Date(c.createdAt).getTime());
    return new Date(Math.min(...dates)).getFullYear();
  }, [collections]);

  async function reloadCollections() {
    setCollections(await Collections.list());
  }

  return (
    <div style={{
      flex: 1, overflow: 'auto',
      padding: isMobile ? '16px 14px' : isCompact ? '20px 24px' : '24px 48px',
    }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24,
          flexWrap: isMobile ? 'wrap' : 'nowrap',
        }}>
          <div style={{
            width: 96, height: 96, borderRadius: '50%',
            background: Tokens.ink, color: Tokens.paperLight,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: '"Italianno", cursive', fontSize: 50,
            border: `3px solid ${Tokens.paper}`,
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
          }}>{user?.username[0]?.toUpperCase() ?? '?'}</div>
          <div>
            <h1 style={{
              margin: 0, fontFamily: '"Cormorant Garamond", serif',
              fontSize: 30, fontWeight: 600,
            }}>{user?.username}</h1>
            <div style={{ color: Tokens.inkMuted, fontSize: 14, fontStyle: 'italic' }}>
              {user?.email}
            </div>
          </div>
          <div style={{ flex: 1 }} />
          {season?.inSeason && (
            <InkButton icon="🎉" onClick={() => navigate('/recap')}
              style={{ background: Tokens.forest, marginRight: 8 }}>
              {t('myRecap', { year: season.year })}
            </InkButton>
          )}
          <InkButton variant="outline" icon="↩"
            onClick={() => logout().then(() => navigate('/login'))}>
            {t('logout')}
          </InkButton>
        </div>

        {/* ─── Stats : 4 cartes Cabinet ───────────────── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
          gap: 14, marginBottom: 32,
        }}>
          <StatCard n={stats.species.toString()} label={t('stats.species')} />
          <StatCard n={stats.photos.toString()} label={t('stats.photographs')} />
          <StatCard n={stats.countries.toString()} label={t('stats.countries')} />
          <StatCard n={memberSince?.toString() ?? '—'} label={t('stats.memberSince')} small />
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isCompact ? '1fr' : '1fr 1fr',
          gap: 24, marginBottom: 32,
        }}>
          <CollectionsPanel collections={collections} currentId={user?.currentCollectionId}
            ownerId={user?.id} readOnly={user?.isDemo} onChange={reloadCollections} onSelect={async (id) => {
              await Collections.select(id); await refresh();
            }} />

          <section>
            <SectionTitle>{t('recentActivity.title')}</SectionTitle>
            <div style={{
              background: Tokens.paperLight, border: `1px solid ${Tokens.inkLight}`,
              maxHeight: 480, overflowY: 'auto', overflowX: 'hidden',
            }}>
              {uploads.length === 0 && (
                <div style={{
                  padding: 16, fontStyle: 'italic', color: Tokens.inkMuted, fontSize: 13,
                }}>{t('recentActivity.empty')}</div>
              )}
              {visibleUploads.map((u, i) => (
                <div key={u.uploadId} style={{
                  display: 'flex', gap: 12, padding: '12px 14px',
                  borderBottom: i < visibleUploads.length - 1 ? `1px dotted ${Tokens.inkLight}` : 'none',
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: '50%',
                    border: `1px solid ${Tokens.inkMuted}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, color: Tokens.inkSoft, fontSize: 12,
                  }}>+</div>
                  <div style={{ flex: 1, fontSize: 13.5 }}>
                    <div>
                      <Trans t={t} i18nKey="recentActivity.added" count={u.imagesUploaded}
                        components={{ strong: <strong /> }} />
                      {u.imagesChanged > 0 && (
                        <Trans t={t} i18nKey="recentActivity.changed" count={u.imagesChanged}
                          components={{ strong: <strong /> }} />
                      )}
                      {u.imagesDeleted > 0 && (
                        <Trans t={t} i18nKey="recentActivity.deleted" count={u.imagesDeleted}
                          components={{ strong: <strong /> }} />
                      )}
                      <Trans t={t} i18nKey="recentActivity.target"
                        values={{ collection: u.collectionTitle }}
                        components={{ collection: <em style={{ fontWeight: 500 }} /> }} />
                    </div>
                    <div style={{
                      fontSize: 11.5, color: Tokens.inkMuted, fontStyle: 'italic', marginTop: 1,
                    }}>{new Date(u.createdAt).toLocaleString('fr-FR')}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
              marginTop: 6, fontSize: 12, color: Tokens.inkMuted, fontStyle: 'italic',
            }}>
              <span>{t('recentActivity.period')}</span>
              {uploads.length > UPLOAD_PREVIEW && (
                <button type="button" aria-expanded={showAllUploads}
                  onClick={() => setShowAllUploads((v) => !v)} style={{
                    padding: 0, background: 'none', border: 'none', cursor: 'pointer',
                    fontFamily: 'inherit', fontSize: 13, fontStyle: 'normal',
                    color: Tokens.inkMuted, textDecoration: 'underline',
                  }}>
                  {showAllUploads
                    ? t('recentActivity.showLess')
                    : t('recentActivity.showAll', { count: uploads.length })}
                </button>
              )}
            </div>

            <SectionTitle style={{ marginTop: 24 }}>{t('classes.title')}</SectionTitle>
            <div style={{
              background: Tokens.paperLight,
              border: `1px solid ${Tokens.inkLight}`,
              padding: '14px 16px',
            }}>
              {topEntries(classStats, CLASS_PREVIEW, showAllClasses).map(([cls, n]) => (
                <div key={cls} style={{ marginBottom: 8 }}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between',
                    fontSize: 13, marginBottom: 3,
                  }}>
                    <span style={{
                      fontFamily: '"Cormorant Garamond", serif', fontWeight: 500,
                    }}>{cls}</span>
                    <span style={{
                      fontFamily: '"JetBrains Mono", monospace', fontSize: 11,
                      color: Tokens.inkMuted,
                    }}>{n}</span>
                  </div>
                  <div style={{ height: 6, background: Tokens.paperDark }}>
                    <div style={{
                      width: `${(n / maxClass) * 100}%`, height: '100%', background: Tokens.ink,
                    }} />
                  </div>
                </div>
              ))}
              {Object.keys(classStats).length > CLASS_PREVIEW && (
                <button type="button" aria-expanded={showAllClasses}
                  onClick={() => setShowAllClasses((v) => !v)} style={{
                    marginTop: 4, padding: 0, background: 'none', border: 'none', cursor: 'pointer',
                    fontFamily: 'inherit', fontSize: 13, color: Tokens.inkMuted,
                    textDecoration: 'underline',
                  }}>
                  {showAllClasses
                    ? t('classes.showLess')
                    : t('classes.showAll', { count: Object.keys(classStats).length })}
                </button>
              )}
              {Object.keys(classStats).length === 0 && (
                <div style={{ fontStyle: 'italic', color: Tokens.inkMuted, fontSize: 13 }}>
                  {t('classes.empty')}
                </div>
              )}
            </div>
          </section>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isCompact ? '1fr' : '1fr 1fr',
          gap: 24, marginBottom: 32,
        }}>
          <PickerPanel<ThemeDto> title={t('pickers.theme')} items={themes} labels={THEME_LABELS}
            onPick={async (id) => { await Themes.select(id); setThemes(await Themes.list()); await refresh(); }} />
          <PickerPanel<MapTilesDto> title={t('pickers.mapTiles')} items={mapTiles} labels={MAP_TILES_LABELS}
            onPick={async (id) => { await MapTiles.select(id); setMapTiles(await MapTiles.list()); await refresh(); }} />
        </div>

        {!user?.isDemo && <AccountSettings />}
      </div>
    </div>
  );
}

function StatCard({ n, label, small }: { n: string; label: string; small?: boolean }) {
  return (
    <div style={{
      background: Tokens.paperLight,
      border: `1px solid ${Tokens.inkMuted}`,
      padding: '18px 20px', textAlign: 'center',
      position: 'relative',
    }}>
      <CornerFlourish corner="tl" size={20} />
      <CornerFlourish corner="tr" size={20} />
      <CornerFlourish corner="bl" size={20} />
      <CornerFlourish corner="br" size={20} />
      <div style={{
        fontFamily: '"Cormorant Garamond", serif',
        fontSize: small ? 30 : 40, fontWeight: 600,
        color: Tokens.ink, lineHeight: 1,
      }}>{n}</div>
      <div style={{
        fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase',
        color: Tokens.inkMuted, marginTop: 6,
        fontFamily: '"Cormorant Garamond", serif',
      }}>{label}</div>
    </div>
  );
}

function SectionTitle({ children, style = {} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <h3 style={{
      margin: 0, marginBottom: 10,
      fontFamily: '"Cormorant Garamond", serif',
      fontSize: 18, fontWeight: 600,
      paddingBottom: 6,
      borderBottom: `1px solid ${Tokens.inkLight}`,
      ...style,
    }}>{children}</h3>
  );
}

function PickerPanel<T extends { id: number; name: string; description: string; active: boolean }>({
  title, items, labels, onPick,
}: {
  title: string; items: T[]; labels: Parameters<typeof labelOf>[0]; onPick: (id: number) => Promise<void>;
}) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div style={{
        background: Tokens.paperLight, border: `1px solid ${Tokens.inkLight}`,
      }}>
        {items.map((it) => (
          <label key={it.id} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 14px', borderBottom: `1px dotted ${Tokens.inkLight}`,
            cursor: it.active ? 'default' : 'pointer',
            background: it.active ? Tokens.paperDark : 'transparent',
          }}>
            <input type="radio" checked={it.active}
              onChange={() => !it.active && onPick(it.id)}
              style={{ accentColor: Tokens.ink }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 600 }}>{labelOf(labels, it).label}</div>
              {labelOf(labels, it).description && (
                <div style={{ fontSize: 11.5, color: Tokens.inkMuted, fontStyle: 'italic' }}>{labelOf(labels, it).description}</div>
              )}
            </div>
          </label>
        ))}
      </div>
    </section>
  );
}

function AccountSettings() {
  const { t } = useTranslation(['profil', 'common']);
  const { user, refresh } = useAuth();
  const { isCompact } = useViewport();
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [deletePwd, setDeletePwd] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const navigate = useNavigate();

  async function trySave(fn: () => Promise<unknown>, success: string) {
    try {
      await fn();
      setMsg({ type: 'ok', text: success });
      await refresh();
    } catch (e) {
      const code = apiErrorCode(e) ?? 'unknown';
      setMsg({ type: 'err', text: code === 'username_taken' ? t('account.errors.usernameTaken')
        : code === 'email_taken' ? t('account.errors.emailTaken')
        : code === 'wrong_password' ? t('account.errors.wrongPassword')
        : code === 'weak_password' ? apiErrorMessage(e, t('account.errors.generic'))
        : t('account.errors.generic') });
    }
  }

  return (
    <section style={{ marginBottom: 40 }}>
      <SectionTitle>{t('account.title')}</SectionTitle>
      <div style={{
        background: Tokens.paperLight, border: `1px solid ${Tokens.inkLight}`,
        padding: 20, display: 'grid',
        gridTemplateColumns: isCompact ? '1fr' : '1fr 1fr', gap: 20,
      }}>
        <div>
          <Label>{t('account.username.label', { username: user?.username })}</Label>
          <input type="text" value={newUsername} placeholder={t('account.username.placeholder')}
            onChange={(e) => setNewUsername(e.target.value)} style={input} />
          <SmallBtn onClick={() => trySave(
            () => Profile.updateUsername(newUsername), t('account.username.success'))}>
            {t('account.update')}
          </SmallBtn>
        </div>

        <div>
          <Label>{t('account.email.label', { email: user?.email })}</Label>
          <input type="email" value={newEmail} placeholder={t('account.email.placeholder')}
            onChange={(e) => setNewEmail(e.target.value)} style={input} />
          <SmallBtn onClick={() => trySave(
            () => Profile.updateEmail(newEmail), t('account.email.success'))}>
            {t('account.update')}
          </SmallBtn>
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <Label>{t('account.password.label')}</Label>
          <input type="password" placeholder={t('account.password.current')} value={oldPwd}
            onChange={(e) => setOldPwd(e.target.value)} style={input} />
          <input type="password" placeholder={t('account.password.new')} value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)} style={input} />
          <input type="password" placeholder={t('account.password.confirmation')} value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)} style={input} />
          <SmallBtn onClick={() => {
            if (newPwd !== confirmPwd) {
              setMsg({ type: 'err', text: t('account.password.mismatch') });
              return;
            }
            trySave(() => Profile.updatePassword(oldPwd, newPwd), t('account.password.success'));
          }}>{t('account.password.submit')}</SmallBtn>
        </div>

        {msg && (
          <div style={{
            gridColumn: '1 / -1',
            fontSize: 13, fontStyle: 'italic',
            color: msg.type === 'ok' ? Tokens.forest : Tokens.oxblood,
          }}>{msg.text}</div>
        )}

        <div style={{
          gridColumn: '1 / -1',
          borderTop: `1px solid ${alpha(Tokens.oxblood, 20)}`, paddingTop: 14, marginTop: 4,
        }}>
          <Label style={{ color: Tokens.oxblood }}>{t('account.danger.title')}</Label>
          {!showDelete ? (
            <button onClick={() => setShowDelete(true)} style={{
              ...smallBtn, color: Tokens.oxblood, borderColor: Tokens.oxblood,
            }}>{t('account.danger.delete')}</button>
          ) : (
            <>
              <input type="password" placeholder={t('account.danger.password')} value={deletePwd}
                onChange={(e) => setDeletePwd(e.target.value)} style={input} />
              <button onClick={async () => {
                if (!window.confirm(t('account.danger.confirmPrompt'))) return;
                try {
                  await Profile.deleteAccount(deletePwd);
                  navigate('/login');
                } catch (e) {
                  setMsg({ type: 'err', text: apiErrorMessage(e, t('account.errors.generic')) });
                }
              }} style={{ ...smallBtn, color: Tokens.paperLight, background: Tokens.oxblood, borderColor: Tokens.oxblood }}>
                {t('account.danger.confirm')}
              </button>
              <button onClick={() => setShowDelete(false)} style={smallBtn}>{t('common:cancel')}</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Label({ children, style = {} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{
    fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase',
    color: Tokens.inkMuted, marginBottom: 6,
    fontFamily: '"Cormorant Garamond", serif', ...style,
  }}>{children}</div>;
}

function SmallBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button onClick={onClick} style={smallBtn}>{children}</button>;
}

const input: React.CSSProperties = {
  width: '100%', background: 'transparent',
  border: 'none', borderBottom: `1px solid ${Tokens.inkMuted}`,
  fontFamily: 'inherit', fontSize: 14, padding: '6px 2px',
  marginBottom: 8, outline: 'none',
};

const smallBtn: React.CSSProperties = {
  marginTop: 4, marginRight: 6,
  padding: '6px 14px', fontSize: 13,
  background: 'transparent',
  border: `1px solid ${Tokens.inkMuted}`,
  color: Tokens.ink, cursor: 'pointer',
  fontFamily: 'inherit',
};
