import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tokens } from '../design/tokens';

export function bannerStorageKey(year: number): string {
  return `retrospective-banner-dismissed-${year}`;
}

function isDismissed(year: number): boolean {
  try {
    return localStorage.getItem(bannerStorageKey(year)) === '1';
  } catch {
    return false;
  }
}

/** Bandeau de décembre invitant à consulter sa rétrospective ; masquable par année. */
export function RetrospectiveBanner({ year }: { year: number }) {
  const [hidden, setHidden] = useState(() => isDismissed(year));
  if (hidden) return null;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(bannerStorageKey(year), '1');
    } catch {
      /* stockage indisponible : masqué pour cette visite seulement */
    }
  }

  return (
    <div role="region" aria-label={`Récap ${year}`} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap',
      padding: '8px 44px 8px 16px', position: 'relative', flexShrink: 0,
      background: Tokens.forest, color: Tokens.paperLight, fontSize: 15,
    }}>
      <span>
        🎉 <strong>Ton récap {year} est prêt !</strong> Revis ton année naturaliste en photos, espèces et lieux.
      </span>
      <Link to="/recap" style={{
        color: Tokens.forest, background: Tokens.paperLight, padding: '3px 12px',
        textDecoration: 'none', fontWeight: 600, border: `1px solid ${Tokens.paperLight}`,
      }}>
        Voir mon récap
      </Link>
      <button type="button" onClick={dismiss} aria-label="Masquer le bandeau du récap" style={{
        position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
        background: 'transparent', border: 'none', color: Tokens.paperLight,
        fontSize: 22, lineHeight: 1, cursor: 'pointer', padding: 4,
      }}>
        ×
      </button>
    </div>
  );
}
