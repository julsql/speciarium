import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tokens, alpha } from '../design/tokens';
import { barPercent, sharePercent } from '../lib/percent';
import { sortGroupedRows } from '../lib/groupedSort';
import { nextSort, type SortState } from '../lib/sortCycle';
import type { ComparisonResult } from '../types/api';
import { Latin } from './atoms';

const tdStyle: React.CSSProperties = {
  padding: '8px 12px', fontSize: 16, color: Tokens.ink, verticalAlign: 'middle',
};

/**
 * Tableau du « grouper par » : une ligne par valeur, une colonne par collection comparée.
 * `unit` : ce que comptent les lignes (espèces distinctes, ou photos).
 */
export function GroupedTable({ data, groupBy, unit }: {
  data: ComparisonResult | null; groupBy: string; unit: 'species' | 'photos';
}) {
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
  const isPhotos = unit === 'photos' || groupBy === 'Espèce';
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
              <td style={{ ...tdStyle, fontStyle: r.isTotal ? 'italic' : 'normal' }}>
                {groupBy === 'Espèce' && !r.isTotal ? <Latin>{r.name}</Latin> : r.name}
              </td>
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

