/** Pages publiques indexables : métadonnées SEO, robots.txt et sitemap. */

export const DEFAULT_SITE_URL = 'https://speciarium.julsql.fr';
export const OG_IMAGE_PATH = '/images/og-image.jpg';

export interface PublicPage {
  path: string;
  title: string;
  description: string;
  priority: string;
  changefreq: string;
}

export const PUBLIC_PAGES: PublicPage[] = [
  {
    path: '/',
    title: 'Speciarium – Votre encyclopédie personnelle des espèces',
    description:
      "Speciarium catalogue vos photos d'espèces : taxonomie iNaturalist et GBIF, "
      + "carte des lieux d'observation, recherche avancée et collections partagées.",
    priority: '1.0',
    changefreq: 'monthly',
  },
  {
    path: '/login',
    title: 'Connexion – Speciarium, votre encyclopédie des espèces',
    description:
      "Connectez-vous à Speciarium pour retrouver votre collection de photos d'espèces, "
      + 'la carte de vos observations et la recherche dans votre catalogue.',
    priority: '0.5',
    changefreq: 'monthly',
  },
  {
    path: '/signup',
    title: 'Créer un compte – Speciarium, encyclopédie des espèces',
    description:
      'Créez votre compte Speciarium et bâtissez votre encyclopédie des espèces '
      + 'rencontrées : photos, taxonomie, carte des observations et collections.',
    priority: '0.5',
    changefreq: 'monthly',
  },
];

export function pageForPath(path: string): PublicPage | undefined {
  return PUBLIC_PAGES.find((p) => p.path === path);
}

export function normalizeSiteUrl(url: string | undefined): string {
  return (url || DEFAULT_SITE_URL).replace(/\/+$/, '');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** JSON-LD de la page d'accueil ; `<` échappé pour ne jamais fermer la balise script. */
export function jsonLd(siteUrl: string, page: PublicPage): string {
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: 'Speciarium',
        url: `${siteUrl}/`,
        inLanguage: 'fr',
        description: page.description,
      },
      {
        '@type': 'WebApplication',
        name: 'Speciarium',
        url: `${siteUrl}/`,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        inLanguage: 'fr',
        description: page.description,
        image: `${siteUrl}${OG_IMAGE_PATH}`,
        author: { '@type': 'Person', name: 'JulSql' },
        isPartOf: { '@id': `${siteUrl}/#website` },
      },
    ],
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Balises <head> d'une page publique (titre, description, canonical, Open Graph, JSON-LD). */
export function headTags(siteUrl: string, page: PublicPage): string {
  const url = `${siteUrl}${page.path}`;
  const image = `${siteUrl}${OG_IMAGE_PATH}`;
  const t = escapeHtml(page.title);
  const d = escapeHtml(page.description);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Speciarium" />',
    '<meta property="og:locale" content="fr_FR" />',
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ];
  if (page.path === '/') {
    tags.push(`<script type="application/ld+json">${jsonLd(siteUrl, page)}</script>`);
  }
  return tags.join('\n    ');
}

const DISALLOWED = [
  '/api/', '/media/', '/ws/', '/especes', '/photos', '/carte', '/profil', '/recap',
  '/profile/', '/reset-password', '/forgot-password',
];

export function robotsTxt(siteUrl: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /login',
    'Allow: /signup',
    ...DISALLOWED.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(siteUrl: string): string {
  const urls = PUBLIC_PAGES.map((p) => [
    '  <url>',
    `    <loc>${siteUrl}${p.path}</loc>`,
    `    <changefreq>${p.changefreq}</changefreq>`,
    `    <priority>${p.priority}</priority>`,
    '  </url>',
  ].join('\n'));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
