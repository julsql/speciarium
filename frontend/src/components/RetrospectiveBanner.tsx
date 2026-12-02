import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('layout');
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
    <div role="region" aria-label={t('retrospectiveBanner.regionLabel', { year })} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap',
      padding: '8px 44px 8px 16px', position: 'relative', flexShrink: 0,
      background: Tokens.forest, color: Tokens.paperLight, fontSize: 15,
    }}>
      <span>
        🎉 <strong>{t('retrospectiveBanner.title', { year })}</strong> {t('retrospectiveBanner.body')}
      </span>
      <Link to="/recap" style={{
        color: Tokens.forest, background: Tokens.paperLight, padding: '3px 12px',
        textDecoration: 'none', fontWeight: 600, border: `1px solid ${Tokens.paperLight}`,
      }}>
        {t('retrospectiveBanner.link')}
      </Link>
      <button type="button" onClick={dismiss} aria-label={t('retrospectiveBanner.dismiss')} style={{
        position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
        background: 'transparent', border: 'none', color: Tokens.paperLight,
        fontSize: 22, lineHeight: 1, cursor: 'pointer', padding: 4,
      }}>
        ×
      </button>
    </div>
  );
}
