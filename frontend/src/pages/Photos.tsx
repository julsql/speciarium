import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Tokens } from '../design/tokens';
import { Latin } from '../components/atoms';
import { PhotoThumb } from '../components/PhotoThumb';
import { Lightbox, LightboxData } from '../components/Lightbox';
import { ResponsiveSidebar } from '../components/ResponsiveSidebar';
import { Photos } from '../api/photos';
import { useBackgroundUpload } from '../hooks/useBackgroundUpload';
import { useViewport } from '../hooks/useViewport';
import { formatDate } from '../design/format';
import type { PhotoDto } from '../types/api';
import { groupPhotos, type Grouping } from './photoSections';
import { photoFilterKey, photoQueryFromParams } from '../lib/photoFilters';
import { PhotoCardsSkeleton, SkeletonBlock, TableRowsSkeleton } from '../components/Skeleton';
import { GroupedTable } from '../components/GroupedTable';
import { CompareCollections } from '../components/CompareCollections';
import { Species } from '../api/species';
import { Collections } from '../api/collections';
import { useAuth } from '../hooks/useAuth';
import type { CollectionDto, ComparisonResult } from '../types/api';

type Size = 'sm' | 'md' | 'lg';
const SIZES: Record<Size, number> = { sm: 80, md: 130, lg: 200 };

export function PagePhotos() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation(['photos', 'common', 'especes']);
  const { dataVersion } = useBackgroundUpload();
  const { isMobile } = useViewport();
  const [items, setItems] = useState<PhotoDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [size, setSize] = useState<Size>('md');
  const [grouping, setGrouping] = useState<Grouping>('year');
  const [lightbox, setLightbox] = useState<LightboxData | null>(null);
  const { user } = useAuth();
  const [collections, setCollections] = useState<CollectionDto[]>([]);
  const [grouped, setGrouped] = useState<ComparisonResult | null>(null);

  // « Grouper par » de la barre latérale : statistiques des photos au lieu de la galerie.
  const groupBy = searchParams.get('group_by') ?? '';
  const compareWith = searchParams.get('compare_with') ?? '';
  const compareIds = compareWith
    ? compareWith.split(',').map((x) => parseInt(x, 10)).filter((n) => !isNaN(n))
    : [];
  const otherCollections = collections.filter((c) => c.id !== user?.currentCollectionId);

  // Read all filters from URL — same as Espèces
  const filterKey = photoFilterKey(searchParams);

  // useLayoutEffect : données en cache (retour sur l'onglet) affichées dès la première image.
  useLayoutEffect(() => {
    if (groupBy) return;
    const q = photoQueryFromParams(searchParams);
    const hit = Photos.peekList({ ...q, all: true });
    if (hit) { setItems(hit.items); setLoading(false); return; }
    setLoading(true);
    Photos.list({ ...q, all: true })
      .then((r) => setItems(r.items))
      .finally(() => setLoading(false));
  }, [filterKey, dataVersion, groupBy]);

  useLayoutEffect(() => {
    if (!groupBy) { setGrouped(null); return; }
    const { species_id: _s, upload_action_id: _u, ...q } = photoQueryFromParams(searchParams);
    const hit = Species.peekGrouped(groupBy, compareIds, q, 'photos');
    if (hit) { setGrouped(hit); setLoading(false); return; }
    setLoading(true);
    Species.grouped(groupBy, compareIds, q, 'photos')
      .then(setGrouped)
      .finally(() => setLoading(false));
  }, [filterKey, dataVersion, groupBy, compareWith]);

  useEffect(() => {
    if (groupBy) Collections.list().then(setCollections).catch(() => setCollections([]));
  }, [groupBy]);

  function setCompare(ids: number[]) {
    const next = new URLSearchParams(searchParams);
    if (ids.length > 0) next.set('compare_with', ids.join(','));
    else next.delete('compare_with');
    setSearchParams(next, { replace: true });
  }

  const sections = useMemo(
    () => groupPhotos(items, grouping, t('unknownYear')),
    [items, grouping, t],
  );

  const speciesCount = useMemo(() => new Set(items.map((p) => p.speciesId)).size, [items]);

  function openPhoto(photo: PhotoDto, idxInSection: number, sectionPhotos: PhotoDto[]) {
    // Navigation entre photos de la section affichée actuellement.
    setLightbox({
      items: sectionPhotos.map((p) => ({
        photo: p,
        latin: p.latinName,
        vernacular: p.frenchName || undefined,
      })),
      index: idxInSection,
    });
  }

  const h = SIZES[size];

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, minWidth: 0, height: '100%' }}>
      <ResponsiveSidebar />

      <main style={{
        flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0,
      }}>
        <div style={{
          padding: isMobile ? '14px 16px' : '18px 32px',
          borderBottom: `1px dotted ${Tokens.inkLight}`,
          background: 'rgba(0,0,0,0.015)',
          display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
        }}>
          <div>
            <h2 style={{
              margin: 0, fontFamily: '"Cormorant Garamond", serif',
              fontSize: 28, fontWeight: 600,
            }}>{groupBy ? t('especes:groupedBy', { groupBy: groupBy.toLowerCase() }) : t('title')}</h2>
            <div style={{
              color: Tokens.inkMuted, fontSize: 13, marginTop: 2, fontStyle: 'italic',
            }}>{groupBy
              ? (grouped
                ? t('especes:valueCount', { count: grouped.rows.filter((r) => !r.isTotal).length })
                : <SkeletonBlock w={120} h={12} />)
              : loading && items.length === 0
              ? <SkeletonBlock w={200} h={12} />
              : t('summary', {
                photos: t('common:count.photography', { count: items.length }),
                species: t('common:count.species', { count: speciesCount }),
              })}</div>
          </div>
          <div style={{ flex: 1 }} />
          {!groupBy && <>
          <span style={{ fontSize: 13, color: Tokens.inkMuted, fontStyle: 'italic' }}>{t('groupBy')}</span>
          <div style={{ display: 'flex', border: `1px solid ${Tokens.inkMuted}` }}>
            {([['year', t('grouping.year')], ['species', t('grouping.species')], ['place', t('grouping.place')]] as [Grouping, string][])
              .map(([k, l], i, arr) => (
                <button key={k} onClick={() => setGrouping(k)} style={{
                  padding: '6px 14px',
                  background: grouping === k ? Tokens.ink : 'transparent',
                  color: grouping === k ? Tokens.paperLight : Tokens.ink,
                  border: 'none',
                  borderRight: i < arr.length - 1 ? `1px solid ${Tokens.inkMuted}` : 'none',
                  cursor: 'pointer',
                  fontFamily: '"EB Garamond", serif', fontSize: 13,
                }}>{l}</button>
              ))}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['sm', 'md', 'lg'] as Size[]).map((k) => (
              <button key={k} onClick={() => setSize(k)} style={{
                width: 32, height: 32,
                background: size === k ? Tokens.ink : 'transparent',
                color: size === k ? Tokens.paperLight : Tokens.ink,
                border: `1px solid ${Tokens.inkMuted}`,
                cursor: 'pointer', fontSize: 13,
              }}>{k === 'sm' ? '⊟' : k === 'md' ? '⊞' : '◰'}</button>
            ))}
          </div>
          </>}
        </div>

        {groupBy ? (
          <div style={{
            flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
            padding: isMobile ? '18px 14px 100px' : '24px 32px',
          }}>
            <CompareCollections collections={otherCollections} selected={compareIds} userId={user?.id}
              onChange={setCompare} />
            {grouped
              ? <GroupedTable data={grouped} groupBy={groupBy} unit="photos" />
              : <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody><TableRowsSkeleton columns={2 + compareIds.length} /></tbody>
              </table>}
          </div>
        ) : (

        <div style={{
          flex: 1, overflow: 'auto',
          padding: isMobile ? '18px 14px 100px' : '24px 32px',
        }}>
          {sections.map(([title, photos]) => (
            <section key={title || '__flat'} style={{ marginBottom: 36 }}>
              {title && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 12 }}>
                  <h3 style={{
                    margin: 0, fontFamily: '"Cormorant Garamond", serif',
                    fontSize: 22, fontWeight: 600,
                  }}>{grouping === 'species' ? <SpeciesTitle title={title} /> : title}</h3>
                  <div style={{ flex: 1, height: 1, background: Tokens.inkLight, opacity: 0.5 }} />
                  <span style={{
                    fontFamily: '"JetBrains Mono", monospace', fontSize: 11,
                    color: Tokens.inkMuted, letterSpacing: 1,
                  }}>{t('common:count.photo', { count: photos.length })}</span>
                </div>
              )}
              <div style={{
                display: 'grid', gap: 10,
                gridTemplateColumns: `repeat(auto-fill, minmax(${h + 20}px, 1fr))`,
              }}>
                {photos.map((p, i) => (
                  <div key={p.id} onClick={() => openPhoto(p, i, photos)} style={{
                    background: Tokens.paperLight, padding: 4,
                    border: `1px solid ${Tokens.inkMuted}`, cursor: 'pointer',
                  }}>
                    <PhotoThumb photo={p} h={h} />
                    <div style={{ padding: '5px 4px 2px', fontSize: 11.5, lineHeight: 1.25 }}>
                      <Latin>{p.latinName}</Latin>
                      <div style={{ color: Tokens.inkMuted, fontSize: 11 }}>
                        {p.country}{p.date ? ' · ' + formatDate(p.date) : ''}
                      </div>
                      {p.details && (
                        <div style={{
                          color: Tokens.inkSoft, fontSize: 11, fontStyle: 'italic',
                          marginTop: 2,
                        }}>« {p.details} »</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {loading && items.length === 0 && <PhotoCardsSkeleton height={h} />}
          {!loading && items.length === 0 && (
            <div style={{
              padding: 50, textAlign: 'center', fontStyle: 'italic', color: Tokens.inkMuted,
            }}>{t('empty')}</div>
          )}
        </div>
        )}
      </main>

      <Lightbox open={!!lightbox} data={lightbox}
        onClose={() => setLightbox(null)}
        onChange={(i) => setLightbox(lightbox ? { ...lightbox, index: i } : null)} />
    </div>
  );
}

/** Titre de section par espèce : nom latin en italique, nom vernaculaire droit. */
function SpeciesTitle({ title }: { title: string }) {
  const [latin, ...rest] = title.split(' · ');
  return (
    <>
      <Latin style={{ fontWeight: 400 }}>{latin}</Latin>
      {rest.length > 0 && <span style={{ fontWeight: 400 }}> · {rest.join(' · ')}</span>}
    </>
  );
}
