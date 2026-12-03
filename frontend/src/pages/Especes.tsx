import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Tokens, alpha } from '../design/tokens';
import { barPercent, sharePercent } from '../lib/percent';
import { Divider, IconBtn, InkButton, Latin } from '../components/atoms';
import { EmptyCollection, hasNoSearchCriteria } from '../components/EmptyCollection';
import { PhotoGrid, PhotoThumb } from '../components/PhotoThumb';
import { Lightbox, LightboxData } from '../components/Lightbox';
import { ResponsiveSidebar } from '../components/ResponsiveSidebar';
import { Species } from '../api/species';
import { useBackgroundUpload } from '../hooks/useBackgroundUpload';
import { useViewport } from '../hooks/useViewport';
import { formatDate } from '../design/format';
import type { ComparisonResult, SpeciesRowDto } from '../types/api';
import { DETAILS_PANEL } from '../lib/panelWidth';
import { ResizableAside } from '../components/ResizableAside';
import { nextSort, type SortState } from '../lib/sortCycle';
import { applyPin } from '../lib/pin';
import { photoComments } from '../lib/comments';
import { Photos } from '../api/photos';
import { Collections } from '../api/collections';
import { useAuth } from '../hooks/useAuth';
import { CompareCollections } from '../components/CompareCollections';
import type { CollectionDto } from '../types/api';
import { SkeletonBlock, TableRowsSkeleton } from '../components/Skeleton';
import { sortGroupedRows } from '../lib/groupedSort';

type ColKey =
  | 'photo' | 'latin' | 'french' | 'kingdom' | 'class' | 'order' | 'family'
  | 'genus' | 'continent' | 'country' | 'region' | 'year' | 'date' | 'comments' | 'n';

// Libellés : clés `especes:columns.<key>`.
const ALL_COLS: { key: ColKey; sortKey?: string }[] = [
  { key: 'photo' },
  { key: 'latin', sortKey: 'latin_name' },
  { key: 'french', sortKey: 'french_name' },
  { key: 'kingdom', sortKey: 'kingdom' },
  { key: 'class', sortKey: 'class_field' },
  { key: 'order', sortKey: 'order_field' },
  { key: 'family', sortKey: 'family' },
  { key: 'genus', sortKey: 'genus' },
  { key: 'continent', sortKey: 'continent' },
  { key: 'country', sortKey: 'country' },
  { key: 'region', sortKey: 'region' },
  { key: 'year', sortKey: 'min_year' },
  { key: 'date', sortKey: 'date' },
  { key: 'comments', sortKey: 'comments' },
  { key: 'n', sortKey: 'number_picture' },
];

const DEFAULT_COLS: Record<string, boolean> = {
  photo: true, latin: true, french: true, kingdom: false,
  class: true, order: true, family: true, genus: false,
  continent: true, country: true, region: false, year: true,
  date: true, comments: false, n: true,
};

const COL_STORAGE_KEY = 'speciarium:visibleColumns:v4';

function loadCols(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COL_STORAGE_KEY);
    return raw ? { ...DEFAULT_COLS, ...JSON.parse(raw) } : DEFAULT_COLS;
  } catch { return DEFAULT_COLS; }
}

export function PageEspeces() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { dataVersion } = useBackgroundUpload();
  const { isMobile } = useViewport();
  /** Ligne à faire défiler et mettre en évidence une fois affichée. */
  const [pendingFocus, setPendingFocus] = useState<number | null>(null);
  const { t } = useTranslation(['especes', 'common']);

  const [rows, setRows] = useState<SpeciesRowDto[]>([]);
  const [total, setTotal] = useState(0);
  const [grouped, setGrouped] = useState<ComparisonResult | null>(null);
  // Vrai dès le départ : squelette plutôt que « aucune espèce » avant la 1re réponse.
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [extraSpecies, setExtraSpecies] = useState<SpeciesRowDto | null>(null);
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  const requestedSpeciesId = searchParams.get('species_id');
  const requestedId = requestedSpeciesId ? parseInt(requestedSpeciesId, 10) : null;

  const filters = useMemo(() => ({
    search: searchParams.get('search') ?? '',
    latin_name: searchParams.get('latin_name') ?? '',
    french_name: searchParams.get('french_name') ?? '',
    kingdom: searchParams.get('kingdom') ?? '',
    class_field: searchParams.get('class_field') ?? '',
    order_field: searchParams.get('order_field') ?? '',
    family: searchParams.get('family') ?? '',
    continent: searchParams.get('continent') ?? '',
    country: searchParams.get('country') ?? '',
    region: searchParams.get('region') ?? '',
    year: searchParams.get('year') ?? '',
    start_date: searchParams.get('start_date') ?? '',
    end_date: searchParams.get('end_date') ?? '',
    group_by: searchParams.get('group_by') ?? '',
    compare_with: searchParams.get('compare_with') ?? '',
    per_page: parseInt(searchParams.get('per_page') ?? '25', 10),
    page: parseInt(searchParams.get('page') ?? '1', 10),
    sort: searchParams.get('sort') ?? 'latin_name',
    direction: (searchParams.get('direction') ?? 'asc') as 'asc' | 'desc',
  }), [searchParams]);

  const [colMenu, setColMenu] = useState(false);
  const [visible, setVisible] = useState(loadCols);
  const [lightbox, setLightbox] = useState<LightboxData | null>(null);
  const { user } = useAuth();
  // Épingler une photo : réservé au propriétaire de la collection courante.
  const [collections, setCollections] = useState<CollectionDto[]>([]);
  useEffect(() => {
    if (!user) return;
    Collections.list().then(setCollections).catch(() => setCollections([]));
  }, [user]);
  const canPin = !!user && !user.isDemo && collections.some(
    (c) => c.id === user.currentCollectionId && c.ownerId === user.id);
  const otherCollections = collections.filter((c) => c.id !== user?.currentCollectionId);
  const compareIds = filters.compare_with
    ? filters.compare_with.split(',').map((x) => parseInt(x, 10)).filter((n) => !isNaN(n))
    : [];

  /** Épingle (ou retire l'épingle de) une photo : mise à jour immédiate, annulée si l'API refuse. */
  function togglePin(row: SpeciesRowDto, photoId: number) {
    const wasPinned = row.allPhotos.some((p) => p.id === photoId && p.pinned);
    const previous = row.allPhotos.find((p) => p.pinned)?.id ?? null;
    const patch = (target: number | null) => {
      setRows((rs) => rs.map((r) => (r.specieId === row.specieId ? applyPin(r, target) : r)));
      setExtraSpecies((e) => (e && e.specieId === row.specieId ? applyPin(e, target) : e));
    };
    patch(wasPinned ? null : photoId);
    (wasPinned ? Photos.unpin(photoId) : Photos.pin(photoId)).catch(() => patch(previous));
  }

  useEffect(() => {
    localStorage.setItem(COL_STORAGE_KEY, JSON.stringify(visible));
  }, [visible]);

  useEffect(() => {
    const q = stripEmpty({
      search: filters.search,
      latin_name: filters.latin_name,
      french_name: filters.french_name,
      kingdom: filters.kingdom,
      class_field: filters.class_field,
      order_field: filters.order_field,
      family: filters.family,
      continent: filters.continent,
      country: filters.country,
      region: filters.region,
      year: filters.year ? parseInt(filters.year, 10) : undefined,
      start_date: filters.start_date,
      end_date: filters.end_date,
    });
    setLoading(true);
    if (filters.group_by) {
      const compareIds = filters.compare_with
        ? filters.compare_with.split(',').map((s) => parseInt(s, 10)).filter((n) => !isNaN(n))
        : [];
      Species.grouped(filters.group_by, compareIds, q).then((r) => {
        setGrouped(r); setRows([]); setTotal(0);
      }).finally(() => setLoading(false));
    } else {
      Species.list({
        ...q,
        sort: filters.sort, direction: filters.direction,
        page: filters.page, per_page: filters.per_page,
        // Lien vers une espèce (ex. depuis la carte) : le backend renvoie la page qui la contient.
        focus_id: requestedId ?? undefined,
      }).then((r) => {
        setRows(r.items); setTotal(r.total); setGrouped(null);
        if (requestedId != null && r.items.find((x) => x.specieId === requestedId)) {
          setSelectedId(requestedId);
          setPendingFocus(requestedId);
          // Espèce trouvée : on fige la page atteinte et on retire species_id de l'URL,
          // pour que la pagination manuelle ne ramène pas sur cette espèce.
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('page', String(r.page));
            next.delete('species_id');
            return next;
          }, { replace: true });
        }
      }).finally(() => setLoading(false));
    }
  }, [filters, dataVersion]);

  // Si l'espèce demandée n'est pas dans la page courante : fetch séparé pour
  // alimenter quand même le panneau droit.
  useEffect(() => {
    if (requestedId == null) { setExtraSpecies(null); return; }
    if (rows.find((r) => r.specieId === requestedId)) { setExtraSpecies(null); return; }
    Species.get(requestedId).then(setExtraSpecies).catch(() => setExtraSpecies(null));
  }, [requestedId, rows]);

  // Scroll vers la ligne demandée dès qu'elle apparaît dans le tableau.
  useEffect(() => {
    if (pendingFocus == null) return;
    const el = rowRefs.current[pendingFocus];
    if (el) {
      setPendingFocus(null);
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Petit flash pour matérialiser la sélection
      el.animate(
        [
          { background: 'color-mix(in srgb, var(--forest) 18%, transparent)' },
          { background: 'color-mix(in srgb, var(--forest) 45%, transparent)' },
          { background: 'color-mix(in srgb, var(--forest) 18%, transparent)' },
        ],
        { duration: 1200, iterations: 1 }
      );
    }
  }, [pendingFocus, rows]);

  function update(patch: Record<string, string | number | undefined>) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === '') next.delete(k);
      else next.set(k, String(v));
    }
    if (!('page' in patch)) next.delete('page');
    setSearchParams(next, { replace: true });
  }

  // Tri explicite (null : ordre par défaut, nom latin croissant, sans flèche).
  const activeSort: SortState = searchParams.get('sort')
    ? { sort: filters.sort, direction: filters.direction }
    : null;

  function toggleSort(sortKey: string) {
    const next = nextSort(activeSort, sortKey);
    update({ sort: next?.sort, direction: next?.direction, page: undefined });
  }

  const selected = rows.find((r) => r.specieId === selectedId)
    ?? (extraSpecies && extraSpecies.specieId === selectedId ? extraSpecies : undefined);
  const totalPages = Math.max(1, Math.ceil(total / filters.per_page));
  // Photos de la visionneuse relues dans l'espèce courante (état d'épingle à jour), dans
  // l'ordre d'ouverture : épingler ne doit pas faire sauter la photo affichée.
  const lightboxData: LightboxData | null = lightbox && selected
    ? {
        index: lightbox.index,
        items: lightbox.items.map((it) => ({
          ...it, photo: selected.allPhotos.find((p) => p.id === it.photo.id) ?? it.photo,
        })),
      }
    : lightbox;

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, minWidth: 0, height: '100%' }}>

      <ResponsiveSidebar />

      <main style={{
        flex: 1,
        padding: isMobile ? '14px 14px' : '20px 26px',
        overflow: 'hidden',
        display: 'flex', flexDirection: 'column', minWidth: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <h2 style={{
              margin: 0, fontFamily: '"Cormorant Garamond", serif',
              fontSize: isMobile ? 22 : 30, fontWeight: 600,
            }}>{filters.group_by
              ? t('groupedBy', { groupBy: filters.group_by.toLowerCase() })
              : t('title')}</h2>
            <div style={{ color: Tokens.inkMuted, fontSize: 15, marginTop: 2, fontStyle: 'italic' }}>
              {grouped
                ? t('valueCount', { count: grouped.rows.filter((r) => !r.isTotal).length })
                : rows.length === 0 && loading
                  ? <SkeletonBlock w={120} h={12} />
                  : t('common:count.species', { count: total })}
              {loading && rows.length > 0 && ` · ${t('common:loading')}`}
            </div>
          </div>
          {!grouped && (
            <div style={{ position: 'relative' }}>
              <IconBtn title={t('columnsButton')} active={colMenu} onClick={() => setColMenu(!colMenu)}>⊞</IconBtn>
              {colMenu && <ColumnsMenu visible={visible} setVisible={setVisible} onClose={() => setColMenu(false)} />}
            </div>
          )}
        </div>

        {grouped ? (
          <>
            <CompareCollections collections={otherCollections} selected={compareIds} userId={user?.id}
              onChange={(ids) => update({ compare_with: ids.length > 0 ? ids.join(',') : undefined })} />
            <GroupedTable data={grouped} groupBy={filters.group_by} />
          </>
        ) : (
          <>
            <div style={{
              flex: 1, overflowX: 'auto', overflowY: 'auto',
              minHeight: 0, minWidth: 0, width: '100%', maxWidth: '100%',
              border: `1px solid ${Tokens.inkMuted}`,
              background: Tokens.paperLight,
            }}>
              <table style={{
                // Toute la largeur disponible ; défilement horizontal si c'est trop étroit.
                width: '100%', minWidth: 'max-content',
                borderCollapse: 'collapse', fontFamily: '"EB Garamond", serif',
              }}>
                <thead>
                  <tr style={{
                    background: Tokens.paperDark,
                    borderBottom: `1.5px solid ${Tokens.inkSoft}`,
                    position: 'sticky', top: 0, zIndex: 1,
                  }}>
                    {ALL_COLS.filter((c) => visible[c.key]).map((c) => (
                      <th key={c.key}
                        onClick={() => c.sortKey && toggleSort(c.sortKey)}
                        aria-sort={activeSort && activeSort.sort === c.sortKey
                          ? (activeSort.direction === 'asc' ? 'ascending' : 'descending')
                          : undefined}
                        style={{
                          padding: '10px 12px', textAlign: 'left',
                          fontSize: 12.5, fontWeight: 600, letterSpacing: 1.5,
                          textTransform: 'uppercase', color: Tokens.inkSoft,
                          fontFamily: '"Cormorant Garamond", serif',
                          whiteSpace: 'nowrap', background: Tokens.paperDark,
                          cursor: c.sortKey ? 'pointer' : 'default',
                        }}>
                        {t(`columns.${c.key}`)}
                        {c.sortKey && activeSort?.sort === c.sortKey && (
                          <span style={{ opacity: 0.5, marginLeft: 4 }}>
                            {filters.direction === 'asc' ? '↑' : '↓'}
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.specieId}
                      ref={(el) => { rowRefs.current[row.specieId] = el; }}
                      // Clic sur la ligne sélectionnée : referme le panneau.
                      onClick={() => setSelectedId((id) => (id === row.specieId ? null : row.specieId))}
                      className={`species-row${row.specieId === (selected?.specieId ?? -1) ? ' species-row--selected' : ''}`}
                      aria-selected={row.specieId === (selected?.specieId ?? -1)}
                      style={{
                        borderBottom: `1px dotted ${Tokens.inkLight}`,
                        cursor: 'pointer',
                      }}>
                      {visible.photo && <td style={tdStyle}>
                        {row.allPhotos[0] ? (
                          <div style={{ width: 56, height: 56 }}>
                            <PhotoThumb photo={row.allPhotos[0]} w={56} h={56} alt={row.latinName} />
                          </div>
                        ) : (
                          <div style={{ width: 56, height: 56, background: Tokens.paperDark,
                            border: `1px solid ${Tokens.inkLight}` }} />
                        )}
                      </td>}
                      {visible.latin && <td style={tdStyle}><Latin style={{ fontSize: 18 }}>{row.latinName}</Latin></td>}
                      {visible.french && <td style={tdStyle}>{row.frenchName || '—'}</td>}
                      {visible.kingdom && <td style={tdStyle}>{row.kingdom || '—'}</td>}
                      {visible.class && <td style={tdStyle}>{row.classField || '—'}</td>}
                      {visible.order && <td style={tdStyle}>{row.orderField || '—'}</td>}
                      {visible.family && <td style={tdStyle}>{row.family || '—'}</td>}
                      {visible.genus && <td style={tdStyle}>{row.genus || '—'}</td>}
                      {visible.continent && <td style={tdStyle}><MultiLine values={row.continents} /></td>}
                      {visible.country && <td style={tdStyle}><MultiLine values={row.countries} /></td>}
                      {visible.region && <td style={tdStyle}><MultiLine values={row.regions} /></td>}
                      {visible.year && <td style={tdStyle}>
                        <MultiLine values={uniqueYears(row.allPhotos.map((p) => p.year))} />
                      </td>}
                      {visible.date && <td style={tdStyle}>
                        <MultiLine values={row.allPhotos.map((p) => formatDate(p.date)).filter((d) => d !== '—')} />
                      </td>}
                      {visible.comments && <td style={{ ...tdStyle, maxWidth: 360, whiteSpace: 'normal' }}>
                        <Comments values={photoComments(row.allPhotos)} />
                      </td>}
                      {visible.n && <td style={{
                        ...tdStyle, textAlign: 'right',
                        fontFamily: '"JetBrains Mono", monospace',
                      }}>{row.numberPicture}</td>}
                    </tr>
                  ))}
                  {rows.length === 0 && loading && (
                    <TableRowsSkeleton columns={Object.values(visible).filter(Boolean).length}
                      thumb={visible.photo ? 56 : undefined} />
                  )}
                  {rows.length === 0 && !loading && (
                    <tr><td colSpan={Object.values(visible).filter(Boolean).length} style={{
                      padding: 30, textAlign: 'center', fontStyle: 'italic', color: Tokens.inkMuted,
                    }}>{hasNoSearchCriteria(filters) ? <EmptyCollection /> : t('empty')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginTop: 10, color: Tokens.inkMuted, fontSize: 15,
            }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select value={filters.per_page}
                  onChange={(e) => update({ per_page: parseInt(e.target.value, 10), page: 1 })}
                  style={{
                    padding: '4px 8px', border: `1px solid ${Tokens.inkLight}`,
                    background: 'transparent', fontFamily: 'inherit', fontSize: 15,
                  }}>
                  {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <span>{t('pagination.perPage')}</span>
              </div>
              <span>{t('pagination.page', { page: filters.page, total: totalPages })}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <PageBtn label="‹" disabled={filters.page <= 1}
                  onClick={() => update({ page: filters.page - 1 })} />
                <PageBtn label="›" disabled={filters.page >= totalPages}
                  onClick={() => update({ page: filters.page + 1 })} />
              </div>
            </div>
          </>
        )}
      </main>

      {!grouped && selected && (
        <SpeciesDetailsPanel
          selected={selected}
          isMobile={isMobile}
          onClose={() => setSelectedId(null)}
          onOpenLightbox={(i) => selected && setLightbox({
            items: selected.allPhotos.map((p) => ({
              photo: p, latin: selected.latinName, vernacular: selected.frenchName,
            })),
            index: i,
          })}
          onViewMap={() => selected && navigate(`/carte?species_id=${selected.specieId}`)}
          onTogglePin={canPin ? (photoId) => togglePin(selected, photoId) : undefined}
        />
      )}

      <Lightbox open={!!lightbox} data={lightboxData}
        onClose={() => setLightbox(null)}
        onChange={(i) => setLightbox(lightbox ? { ...lightbox, index: i } : null)}
        onTogglePin={canPin && selected ? (photo) => togglePin(selected, photo.id) : undefined} />
    </div>
  );
}

function SpeciesDetailsPanel({ selected, isMobile, onClose, onOpenLightbox, onViewMap, onTogglePin }: {
  selected: SpeciesRowDto | undefined;
  isMobile: boolean;
  onClose: () => void;
  onOpenLightbox: (index: number) => void;
  onViewMap: () => void;
  onTogglePin?: (photoId: number) => void;
}) {
  const { t } = useTranslation('especes');
  const content = selected ? (
    <>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6,
      }}>
        <div style={{
          fontSize: 12.5, letterSpacing: 1.5, textTransform: 'uppercase',
          color: Tokens.inkMuted,
          fontFamily: '"Cormorant Garamond", serif',
        }}>{t('details.selected')}</div>
        <button onClick={onClose} aria-label={t('details.close')} title={t('details.close')} style={{
          background: 'transparent', border: 'none', cursor: 'pointer',
          fontSize: 26, color: Tokens.inkMuted, padding: '0 2px', lineHeight: 1,
        }}>×</button>
      </div>

      <div style={{ marginBottom: 14 }}>
        <Latin style={{ fontSize: 26, lineHeight: 1.1 }}>{selected.latinName}</Latin>
        {selected.frenchName && (
          <div style={{
            fontFamily: '"Italianno", cursive', fontSize: 30,
            color: Tokens.ink, lineHeight: 1, marginTop: 2,
          }}>{selected.frenchName}</div>
        )}
      </div>

      <PhotoGrid photos={selected.allPhotos} onOpen={onOpenLightbox}
        pinnedId={selected.allPhotos.find((p) => p.pinned)?.id ?? null}
        onTogglePin={onTogglePin && ((p) => onTogglePin(Number(p.id)))} />

      <Divider glyph="❀" style={{ margin: '16px 0 14px' }} />

      <SpeciesMetadata photos={selected.allPhotos} />

      <SpeciesComments photos={selected.allPhotos} />

      {selected.allPhotos.some((p) => p.latitude != null && p.longitude != null) && (
        <InkButton icon="✦" onClick={onViewMap}
          style={{ width: '100%', justifyContent: 'center' }}>
          {t('details.viewOnMap')}
        </InkButton>
      )}
    </>
  ) : (
    <div style={{ color: Tokens.inkMuted, fontStyle: 'italic', fontSize: 15 }}>
      {t('details.placeholder')}
    </div>
  );

  // Tant qu'on n'est pas en téléphone, on garde le panneau en colonne inline
  // (la sidebar gauche, elle, passe en drawer dès isCompact, ce qui libère
  // de la place pour conserver le panneau droit visible même quand le user
  // zoome dans le navigateur).
  if (!isMobile) {
    return <ResizablePanel>{content}</ResizablePanel>;
  }
  // Mobile : bottom sheet
  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(28,18,8,0.55)',
      display: 'flex',
      alignItems: isMobile ? 'flex-end' : 'stretch',
      justifyContent: isMobile ? 'stretch' : 'flex-end',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: Tokens.paperLight,
        width: isMobile ? '100%' : 'min(360px, 90vw)',
        height: isMobile ? 'min(80vh, 600px)' : '100%',
        padding: '20px 20px',
        overflowY: 'auto',
        boxShadow: isMobile ? '0 -4px 24px rgba(0,0,0,0.25)' : '-4px 0 24px rgba(0,0,0,0.25)',
      }}>{content}</div>
    </div>
  );
}

function SpeciesMetadata({ photos }: {
  photos: { date: string | null; country: string; region: string }[];
}) {
  // Combinaisons distinctes pays + région, ordre d'apparition conservé.
  const places: { country: string; region: string }[] = [];
  const seenPlace = new Set<string>();
  for (const p of photos) {
    if (!p.country) continue;
    const key = `${p.country}|${p.region ?? ''}`;
    if (seenPlace.has(key)) continue;
    seenPlace.add(key);
    places.push({ country: p.country, region: p.region });
  }

  // Dates distinctes formatées, triées par récence.
  const datesFmt = Array.from(
    new Set(photos.map((p) => p.date).filter((d): d is string => !!d))
  )
    .sort((a, b) => (a < b ? 1 : -1))
    .map(formatDate);

  if (places.length === 0 && datesFmt.length === 0) return null;

  return (
    <div style={{
      marginBottom: 14,
      fontSize: 15, color: Tokens.inkMuted, fontStyle: 'italic',
      textAlign: 'center',
      display: 'flex', flexDirection: 'column', gap: 2,
    }}>
      {places.map((p, i) => (
        <div key={i}>
          {p.country}{p.region ? `, ${p.region}` : ''}
        </div>
      ))}
      {datesFmt.length > 0 && places.length > 0 && (
        <div style={{ height: 4 }} />
      )}
      {datesFmt.map((d) => <div key={d}>{d}</div>)}
    </div>
  );
}

function SpeciesComments({ photos }: { photos: { date: string | null; details: string }[] }) {
  // Liste les commentaires non vides, déduplique en gardant l'ordre.
  const entries = photos
    .filter((p) => p.details && p.details.trim())
    .map((p) => ({ date: p.date, text: p.details.trim() }));
  const { t } = useTranslation('especes');
  if (entries.length === 0) return null;

  // Déduplique sur le texte (les mêmes notes peuvent revenir sur plusieurs photos).
  const seen = new Set<string>();
  const unique = entries.filter((e) => {
    if (seen.has(e.text)) return false;
    seen.add(e.text); return true;
  });

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 12.5, letterSpacing: 1.5, textTransform: 'uppercase',
        color: Tokens.inkMuted, marginBottom: 6,
        fontFamily: '"Cormorant Garamond", serif',
      }}>{t('details.comments')}</div>
      <div style={{
        background: Tokens.paperLight,
        border: `1px solid ${Tokens.inkLight}`,
        padding: '8px 10px',
        fontSize: 15, color: Tokens.inkSoft,
        display: 'flex', flexDirection: 'column', gap: 6,
      }}>
        {unique.map((e, i) => (
          <div key={i}>
            <span style={{ fontStyle: 'italic' }}>« {e.text} »</span>
            {e.date && (
              <span style={{
                marginLeft: 8, color: Tokens.inkMuted, fontSize: 12.5,
              }}>{formatDate(e.date)}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function MultiLine({ values }: { values: (string | number)[] }) {
  if (values.length === 0) return <span>—</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {values.map((v, i) => <span key={i}>{v}</span>)}
    </div>
  );
}

function uniqueYears(years: (number | null | undefined)[]): string[] {
  const set = new Set<number>();
  for (const y of years) if (y != null) set.add(y);
  return Array.from(set).sort((a, b) => b - a).map(String);
}

const tdStyle: React.CSSProperties = {
  padding: '8px 12px', fontSize: 16, color: Tokens.ink, verticalAlign: 'middle',
};

function PageBtn({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: '4px 10px',
      border: `1px solid ${Tokens.inkLight}`,
      background: 'transparent', color: Tokens.ink,
      opacity: disabled ? 0.3 : 1,
      cursor: disabled ? 'not-allowed' : 'pointer',
    }}>{label}</button>
  );
}

function ColumnsMenu({ visible, setVisible, onClose }: {
  visible: Record<string, boolean>;
  setVisible: (v: Record<string, boolean>) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(['especes', 'common']);
  return (
    <div style={{
      position: 'absolute', top: 'calc(100% + 8px)', right: 0,
      width: 240, padding: 14,
      background: Tokens.paperLight,
      border: `1px solid ${Tokens.inkMuted}`,
      boxShadow: `4px 4px 0 ${alpha(Tokens.inkLight, 20)}`, zIndex: 5,
    }}>
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8, color: Tokens.inkSoft }}>
        {t('columnsMenu.title')}
      </div>
      {ALL_COLS.map(({ key }) => (
        <label key={key} style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '4px 0', fontSize: 16, cursor: 'pointer',
          color: visible[key] ? Tokens.ink : Tokens.inkMuted,
        }}>
          <input type="checkbox" checked={!!visible[key]}
            onChange={(e) => setVisible({ ...visible, [key]: e.target.checked })}
            style={{ accentColor: Tokens.ink }} />
          {t(`columns.${key}`)}
        </label>
      ))}
      <div style={{
        borderTop: `1px dotted ${Tokens.inkMuted}`,
        marginTop: 10, paddingTop: 8, display: 'flex',
      }}>
        <span style={{ fontSize: 13.5, color: Tokens.inkMuted, cursor: 'pointer', marginLeft: 'auto' }}
          onClick={onClose}>{t('common:close')}</span>
      </div>
    </div>
  );
}

function GroupedTable({ data, groupBy }: { data: ComparisonResult | null; groupBy: string }) {
  const { t } = useTranslation('especes');
  // Tri local (asc → desc → ordre par défaut), remis à zéro quand le regroupement change.
  const [sortState, setSortState] = useState<{ by: string; sort: SortState }>({ by: groupBy, sort: null });
  const sort = sortState.by === groupBy ? sortState.sort : null;
  const toggle = (key: string) => setSortState({ by: groupBy, sort: nextSort(sort, key) });
  if (!data || data.columns.length === 0) {
    return (
      <div style={{ flex: 1, padding: 30, textAlign: 'center', fontStyle: 'italic', color: Tokens.inkMuted }}>
        {t('grouped.noResult')}
      </div>
    );
  }
  const { columns } = data;
  const rows = sortGroupedRows(data.rows, sort);
  const header = (key: string, label: string, style: React.CSSProperties) => (
    <th key={key} onClick={() => toggle(key)} style={{ ...style, cursor: 'pointer' }}
      aria-sort={sort?.sort === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
      {label}
      {sort?.sort === key && (
        <span style={{ opacity: 0.5, marginLeft: 4 }}>{sort.direction === 'asc' ? '↑' : '↓'}</span>
      )}
    </th>
  );
  // Total réel par colonne (espèces distinctes) : une espèce vue dans 2 pays compte dans
  // 2 lignes, la somme des lignes dépasse alors le total. Repli : somme (ancienne API).
  const sums = columns.map((c) =>
    rows.filter((r) => !r.isTotal)
      .reduce((acc, r) => acc + (Number(r[`collection_${c.id}`]) || 0), 0)
  );
  const totals = columns.map((c, i) => c.total ?? sums[i]);
  const overlap = sums.some((s, i) => s > totals[i]);
  const isPhotos = groupBy === 'Espèce';
  const maxes = columns.map((c) =>
    Math.max(0, ...rows.filter((r) => !r.isTotal).map((r) => Number(r[`collection_${c.id}`]) || 0))
  );

  return (
    <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto' }}>
      <table style={{
        width: '100%', borderCollapse: 'collapse', fontFamily: '"EB Garamond", serif',
        border: `1px solid ${Tokens.inkMuted}`, background: Tokens.paperLight,
      }}>
        <thead>
          <tr style={{
            background: Tokens.paperDark, borderBottom: `1.5px solid ${Tokens.inkSoft}`,
            position: 'sticky', top: 0, zIndex: 1,
          }}>
            {header('name', groupBy, { ...thStyle, width: '30%' })}
            {columns.map((c, i) => header(`collection_${c.id}`, c.label,
              { ...thStyle, fontStyle: i > 0 ? 'italic' : 'normal' }))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} style={{
              borderBottom: `1px dotted ${Tokens.inkLight}`,
              background: r.isTotal ? Tokens.paperDark : 'transparent',
              fontWeight: r.isTotal ? 600 : 400,
            }}>
              <td style={{ ...tdStyle, fontStyle: r.isTotal ? 'italic' : 'normal' }}>{r.name}</td>
              {columns.map((c, i) => (
                <td key={c.id} style={tdStyle}>
                  <ShareBar value={Number(r[`collection_${c.id}`]) || 0} total={totals[i]}
                    max={maxes[i]} muted={Boolean(r.isTotal)} />
                </td>
              ))}
            </tr>
          ))}
          <tr style={{ borderTop: `1.5px solid ${Tokens.inkSoft}`, background: Tokens.paperDark }}>
            <td style={{ ...tdStyle, fontWeight: 600 }}>
              {t(isPhotos ? 'grouped.totalPhotos' : 'grouped.totalSpecies')}
            </td>
            {totals.map((sum, i) => (
              <td key={i} style={{
                ...tdStyle, textAlign: 'right',
                fontFamily: '"JetBrains Mono", monospace', fontWeight: 600,
              }}>{sum}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {overlap && (
        <p style={{ margin: '10px 4px', fontSize: 14, fontStyle: 'italic', color: Tokens.inkMuted }}>
          {t('grouped.overlap')}
        </p>
      )}
    </div>
  );
}

/** Barre proportionnelle + effectif + part du total. */
function ShareBar({ value, total, max, muted }: {
  value: number; total: number; max: number; muted: boolean;
}) {
  // Barre relative au maximum de la colonne (lisible) ; le texte garde la part du total.
  const pct = sharePercent(value, total);
  const bar = barPercent(value, max);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div aria-hidden="true" style={{
        flex: 1, minWidth: 60, height: 8, borderRadius: 4,
        background: alpha(Tokens.inkLight, 35), overflow: 'hidden',
      }}>
        <div style={{
          width: `${bar}%`, height: '100%', borderRadius: 4,
          background: muted ? Tokens.inkMuted : Tokens.forest,
        }} />
      </div>
      <span style={{
        minWidth: 36, textAlign: 'right',
        fontFamily: '"JetBrains Mono", monospace',
      }}>{value}</span>
      <span style={{ minWidth: 40, textAlign: 'right', fontSize: 13.5, color: Tokens.inkMuted }}>
        {pct}{'\u00a0'}%
      </span>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '10px 14px', textAlign: 'left',
  fontSize: 12.5, fontWeight: 600, letterSpacing: 1.5,
  textTransform: 'uppercase', color: Tokens.inkSoft,
  fontFamily: '"Cormorant Garamond", serif',
};

function stripEmpty<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v != null && v !== '') out[k as keyof T] = v as T[keyof T];
  }
  return out;
}

/** Panneau de détails à largeur réglable (bord gauche). */
function ResizablePanel({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('especes');
  return (
    <ResizableAside bounds={DETAILS_PANEL} side="right" label={t('details.resize')} style={{
      padding: '16px 14px',
      borderLeft: `1px solid ${Tokens.inkLight}`,
      background: 'rgba(0,0,0,0.015)',
    }}>
      {children}
    </ResizableAside>
  );
}

function Comments({ values }: { values: string[] }) {
  if (values.length === 0) return <span>—</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {values.map((v) => (
        <span key={v} style={{ fontStyle: 'italic', color: Tokens.inkSoft }}>« {v} »</span>
      ))}
    </div>
  );
}
