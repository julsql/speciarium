import { useState } from 'react';
import { Tokens } from '../design/tokens';
import { HelpDialog } from './HelpDialog';

const FILTER_KEYS = [
  'search', 'latin_name', 'french_name', 'kingdom', 'class_field', 'order_field', 'family',
  'continent', 'country', 'region', 'year', 'start_date', 'end_date',
] as const;

/** Vrai si aucun critère de recherche n'est actif (la liste vide reflète alors la collection). */
export function hasNoSearchCriteria(filters: Partial<Record<(typeof FILTER_KEYS)[number], string>>): boolean {
  return FILTER_KEYS.every((k) => !filters[k]);
}

/** État vide : collection sans photo, avec accès au guide d'utilisation. */
export function EmptyCollection() {
  const [help, setHelp] = useState(false);
  return (
    <div style={{ padding: '40px 20px', textAlign: 'center', display: 'grid', gap: 12, justifyItems: 'center' }}>
      <h2 style={{ margin: 0, fontFamily: '"Cormorant Garamond", serif', fontSize: 26 }}>Votre collection est vide</h2>
      <p style={{ margin: 0, color: Tokens.inkSoft }}>
        Avez-vous besoin d'aide sur le fonctionnement du site ou tout autre message&nbsp;?
      </p>
      <button type="button" onClick={() => setHelp(true)} style={{
        padding: '8px 18px', background: Tokens.ink, color: Tokens.paperLight, border: 'none',
        fontFamily: '"EB Garamond", serif', fontSize: 15, cursor: 'pointer',
      }}>
        Voir le guide d'utilisation
      </button>
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}
