import { useTranslation } from 'react-i18next';
import { Tokens } from '../design/tokens';
import type { CollectionDto } from '../types/api';

/** Choix des collections à comparer (vue « Grouper par »), en pastilles à cocher. */
export function CompareCollections({ collections, selected, userId, onChange }: {
  collections: CollectionDto[];
  selected: number[];
  userId: number | undefined;
  onChange: (ids: number[]) => void;
}) {
  const { t } = useTranslation('layout');
  if (collections.length === 0) return null;
  return (
    <div role="group" aria-label={t('sidebar.compareWith')} style={{
      display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14,
    }}>
      <span style={{ fontSize: 15, fontStyle: 'italic', color: Tokens.inkMuted }}>
        {t('sidebar.compareWith')}
      </span>
      {collections.map((c) => {
        const on = selected.includes(c.id);
        const label = c.ownerId !== userId && c.ownerUsername ? `${c.title} (@${c.ownerUsername})` : c.title;
        return (
          <button key={c.id} type="button" aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((id) => id !== c.id) : [...selected, c.id])}
            style={{
              padding: '5px 12px', fontSize: 14, cursor: 'pointer',
              fontFamily: '"EB Garamond", serif',
              border: `1px solid ${on ? Tokens.forest : Tokens.inkMuted}`,
              background: on ? Tokens.forest : 'transparent',
              color: on ? Tokens.paperLight : Tokens.ink,
            }}>
            {on ? '✓ ' : ''}{label}
          </button>
        );
      })}
    </div>
  );
}
