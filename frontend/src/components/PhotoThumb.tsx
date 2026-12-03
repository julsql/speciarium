import { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Tokens } from '../design/tokens';

export interface PhotoLike {
  id: number | string;
  thumbnail: string;
  photo: string;
  latinName?: string;
  numberPicture?: string;
  year?: number | null;
}

export function PhotoThumb({ photo, w = '100%', h = 100, onClick, caption, style = {}, alt }: {
  photo: PhotoLike;
  w?: number | string;
  h?: number | string;
  onClick?: () => void;
  caption?: string;
  style?: CSSProperties;
  alt?: string;
}) {
  return (
    <div onClick={onClick} style={{
      width: w, height: h,
      border: `1px solid ${Tokens.inkLight}`,
      cursor: onClick ? 'pointer' : 'default',
      position: 'relative', overflow: 'hidden',
      flexShrink: 0,
      background: Tokens.paperDark,
      ...style,
    }}>
      <img
        src={photo.thumbnail || photo.photo}
        alt={alt || photo.latinName || ''}
        loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
      {caption && (
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0,
          padding: '14px 10px 8px',
          background: 'linear-gradient(transparent, rgba(40,25,10,0.55))',
          color: Tokens.paperLight,
          fontFamily: '"Italianno", cursive',
          fontSize: 18, lineHeight: 1,
        }}>{caption}</div>
      )}
    </div>
  );
}

export function PhotoGrid({ photos, onOpen, pinnedId, onTogglePin }: {
  photos: PhotoLike[];
  /** Clic sur une photo : ouverture en grand (lightbox). */
  onOpen: (index: number) => void;
  /** Photo épinglée (vignette du tableau). */
  pinnedId?: number | string | null;
  /** Absent : pas de bouton d'épingle (lecture seule). */
  onTogglePin?: (photo: PhotoLike) => void;
}) {
  const { t } = useTranslation('layout');

  if (photos.length === 0) {
    return (
      <div style={{
        padding: 20, textAlign: 'center', fontStyle: 'italic',
        color: Tokens.inkMuted, fontSize: 14,
      }}>{t('photoGrid.empty')}</div>
    );
  }

  // Toutes les photos, à la suite : la grille s'adapte à la largeur du panneau.
  return (
    <div style={{
      display: 'grid', gap: 6,
      gridTemplateColumns: photos.length === 1 ? '1fr' : 'repeat(auto-fill, minmax(120px, 1fr))',
    }}>
      {photos.map((p, i) => {
        const pinned = pinnedId != null && p.id === pinnedId;
        return (
          <div key={p.id} style={{
            position: 'relative',
            outline: pinned ? `2px solid ${Tokens.forest}` : 'none', outlineOffset: 1,
          }}>
            {/* Hauteur proportionnelle à la largeur : le format reste le même quand le panneau s'élargit. */}
            <PhotoThumb photo={p} h="auto" onClick={() => onOpen(i)}
              style={{ aspectRatio: photos.length === 1 ? '4 / 3' : '1 / 1' }} />
            {p.year != null && <span className="photo-year">{p.year}</span>}
            {onTogglePin && (
              <button
                type="button"
                className={`pin-btn${pinned ? ' pin-btn--active' : ''}`}
                aria-pressed={pinned}
                title={pinned ? t('photoGrid.unpin') : t('photoGrid.pin')}
                aria-label={pinned ? t('photoGrid.unpin') : t('photoGrid.pin')}
                onClick={(e) => { e.stopPropagation(); onTogglePin(p); }}
              >
                <PinIcon />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PinIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16 3l5 5-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" />
    </svg>
  );
}
