import type { CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';

export const FEATURE_KEYS = ['catalogue', 'gallery', 'map', 'search', 'collections', 'retrospective'] as const;

export const STEP_KEYS = ['folder', 'naming', 'upload'] as const;

const h2: CSSProperties = {
  fontFamily: '"Cormorant Garamond", serif', fontSize: 30, fontWeight: 600,
  textAlign: 'center', margin: '0 0 18px',
};

const button: CSSProperties = {
  display: 'inline-block', padding: '10px 22px', fontSize: 17, textDecoration: 'none',
  fontFamily: '"EB Garamond", serif', border: `1px solid ${Tokens.ink}`,
};

/**
 * Page d'accueil publique. Ne dépend pas de l'authentification : elle est
 * pré-rendue au build pour le référencement.
 */
export function Landing({ onDemo }: { onDemo?: () => void }) {
  const { t } = useTranslation('landing');
  return (
    <Paper style={{ height: '100%', overflowY: 'auto' }}>
      <main style={{ maxWidth: 980, margin: '0 auto', padding: '48px 20px 64px', display: 'grid', gap: 48 }}>
        <section aria-labelledby="landing-intro-title" style={{ textAlign: 'center', display: 'grid', gap: 18, justifyItems: 'center' }}>
          <img src="/images/papillon.png" alt="" width={84} height={84} style={{ objectFit: 'contain', filter: 'sepia(0.3)' }} />
          <h1 style={{ margin: 0 }}><Logo subtitle={t('intro.motto')} /></h1>
          <Divider style={{ width: '100%', maxWidth: 520 }} />
          <h2 id="landing-intro-title" style={{ ...h2, margin: 0 }}>{t('intro.title')}</h2>
          <p style={{ fontSize: 19, lineHeight: 1.55, maxWidth: 680, margin: 0, color: Tokens.inkSoft }}>
            {t('intro.text')}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link to="/login" style={{ ...button, background: Tokens.ink, color: Tokens.paperLight }}>{t('intro.login')}</Link>
            <Link to="/signup" style={{ ...button, color: Tokens.ink }}>{t('intro.signup')}</Link>
          </div>
          <button type="button" onClick={onDemo} style={{
            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 16, color: Tokens.inkMuted, textDecoration: 'underline',
          }}>
            {t('intro.demo')}
          </button>
        </section>

        <section aria-labelledby="landing-features-title">
          <h2 id="landing-features-title" style={h2}>{t('features.title')}</h2>
          <ul style={{
            listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          }}>
            {FEATURE_KEYS.map((key) => (
              <li key={key}>
                <DoubleFrame padding={18} style={{ background: Tokens.paperLight, height: '100%', boxSizing: 'border-box' }}>
                  <h3 style={{ margin: '0 0 6px', fontFamily: '"Cormorant Garamond", serif', fontSize: 22 }}>{t(`features.${key}.title`)}</h3>
                  <p style={{ margin: 0, lineHeight: 1.5, color: Tokens.inkSoft }}>{t(`features.${key}.text`)}</p>
                </DoubleFrame>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="landing-howto-title" style={{ maxWidth: 720, margin: '0 auto' }}>
          <h2 id="landing-howto-title" style={h2}>{t('howTo.title')}</h2>
          <ol style={{ margin: 0, paddingLeft: 24, display: 'grid', gap: 10, fontSize: 18, lineHeight: 1.5 }}>
            {STEP_KEYS.map((key) => <li key={key}>{t(`howTo.steps.${key}`)}</li>)}
          </ol>
        </section>

        <section aria-labelledby="landing-contact-title" style={{ textAlign: 'center' }}>
          <Divider glyph="✦" style={{ marginBottom: 24 }} />
          <h2 id="landing-contact-title" style={h2}>{t('contact.title')}</h2>
          <p style={{ margin: 0, fontSize: 18 }}>
            <Trans
              t={t}
              i18nKey="contact.text"
              components={{ mail: <a href="mailto:contact@speciarium.julsql.fr" style={{ color: Tokens.forest }} /> }}
            />
          </p>
        </section>
      </main>
    </Paper>
  );
}
