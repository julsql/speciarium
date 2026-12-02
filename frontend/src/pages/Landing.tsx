import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';

export const FEATURES = [
  {
    title: "Catalogue d'espèces",
    text: 'Taxonomie complète (règne, classe, ordre, famille, genre, espèce) et nom vernaculaire, '
      + 'récupérés depuis iNaturalist et GBIF.',
  },
  {
    title: 'Galerie photo',
    text: 'Envoyez un dossier entier de photos : leurs métadonnées sont extraites automatiquement '
      + 'et les photos déjà envoyées sont ignorées.',
  },
  {
    title: 'Carte interactive',
    text: 'Visualisez les lieux de vos observations, avec plusieurs fonds de carte au choix.',
  },
  {
    title: 'Recherche avancée',
    text: 'Filtrez par nom, classe, ordre, famille, continent, pays, région, année ou période.',
  },
  {
    title: 'Collections partagées',
    text: "Partagez une collection avec d'autres utilisateurs et consultez les leurs.",
  },
  {
    title: 'Rétrospective annuelle',
    text: "Retrouvez les statistiques de vos observations de l'année.",
  },
];

export const STEPS = [
  'Préparez un dossier avec un sous-dossier par pays (et, si vous le souhaitez, par région).',
  "Nommez chaque photo par le nom scientifique de l'espèce, par exemple "
    + '« Giraffa camelopardalis angolensis LD311684.jpg ».',
  'Envoyez le dossier : Speciarium détecte les nouvelles photos et celles qui ont été modifiées.',
];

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
  return (
    <Paper style={{ height: '100%', overflowY: 'auto' }}>
      <main style={{ maxWidth: 980, margin: '0 auto', padding: '48px 20px 64px', display: 'grid', gap: 48 }}>
        <section aria-labelledby="landing-intro-title" style={{ textAlign: 'center', display: 'grid', gap: 18, justifyItems: 'center' }}>
          <img src="/images/papillon.png" alt="" width={84} height={84} style={{ objectFit: 'contain', filter: 'sepia(0.3)' }} />
          <h1 style={{ margin: 0 }}><Logo subtitle="Natura artis magistra" /></h1>
          <Divider style={{ width: '100%', maxWidth: 520 }} />
          <h2 id="landing-intro-title" style={{ ...h2, margin: 0 }}>Votre encyclopédie personnelle des espèces</h2>
          <p style={{ fontSize: 19, lineHeight: 1.55, maxWidth: 680, margin: 0, color: Tokens.inkSoft }}>
            Speciarium est conçu comme votre propre encyclopédie des espèces rencontrées et
            photographiées sur Terre&nbsp;: des données encyclopédiques, une carte des lieux de prise
            de vue et un outil de recherche dans votre base.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link to="/login" style={{ ...button, background: Tokens.ink, color: Tokens.paperLight }}>Se connecter</Link>
            <Link to="/signup" style={{ ...button, color: Tokens.ink }}>Créer un compte</Link>
          </div>
          <button type="button" onClick={onDemo} style={{
            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 16, color: Tokens.inkMuted, textDecoration: 'underline',
          }}>
            Visiter en mode témoin
          </button>
        </section>

        <section aria-labelledby="landing-features-title">
          <h2 id="landing-features-title" style={h2}>Fonctionnalités</h2>
          <ul style={{
            listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          }}>
            {FEATURES.map((f) => (
              <li key={f.title}>
                <DoubleFrame padding={18} style={{ background: Tokens.paperLight, height: '100%', boxSizing: 'border-box' }}>
                  <h3 style={{ margin: '0 0 6px', fontFamily: '"Cormorant Garamond", serif', fontSize: 22 }}>{f.title}</h3>
                  <p style={{ margin: 0, lineHeight: 1.5, color: Tokens.inkSoft }}>{f.text}</p>
                </DoubleFrame>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="landing-howto-title" style={{ maxWidth: 720, margin: '0 auto' }}>
          <h2 id="landing-howto-title" style={h2}>Comment ça marche&nbsp;?</h2>
          <ol style={{ margin: 0, paddingLeft: 24, display: 'grid', gap: 10, fontSize: 18, lineHeight: 1.5 }}>
            {STEPS.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </section>

        <section aria-labelledby="landing-contact-title" style={{ textAlign: 'center' }}>
          <Divider glyph="✦" style={{ marginBottom: 24 }} />
          <h2 id="landing-contact-title" style={h2}>Contact</h2>
          <p style={{ margin: 0, fontSize: 18 }}>
            Un bug ou une idée d'amélioration&nbsp;? Écrivez à{' '}
            <a href="mailto:contact@speciarium.julsql.fr" style={{ color: Tokens.forest }}>contact@speciarium.julsql.fr</a>.
          </p>
        </section>
      </main>
    </Paper>
  );
}
