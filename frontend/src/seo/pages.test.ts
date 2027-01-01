import { headTags, jsonLd, normalizeSiteUrl, pageForPath, robotsTxt, sitemapXml } from './pages';

const SITE = 'https://exemple.test';

describe('SEO', () => {
  it('normalise l’URL du site', () => {
    expect(normalizeSiteUrl('https://a.test///')).toBe('https://a.test');
    expect(normalizeSiteUrl(undefined)).toBe('https://speciarium.julsql.fr');
  });

  it('sitemap : les trois pages publiques', () => {
    const xml = sitemapXml(SITE);
    expect(xml).toContain('<loc>https://exemple.test/</loc>');
    expect(xml).toContain('<loc>https://exemple.test/login</loc>');
    expect(xml).toContain('<loc>https://exemple.test/signup</loc>');
    expect(xml).toContain('<priority>1.0</priority>');
  });

  it('robots.txt : pages privées exclues et sitemap référencé', () => {
    const txt = robotsTxt(SITE);
    expect(txt).toContain('Disallow: /api/');
    expect(txt).toContain('Disallow: /profile/');
    expect(txt).toContain('Sitemap: https://exemple.test/sitemap.xml');
  });

  it('balises head : canonical, Open Graph et JSON-LD sur l’accueil seulement', () => {
    const home = headTags(SITE, pageForPath('/')!);
    expect(home).toContain('<link rel="canonical" href="https://exemple.test/" />');
    expect(home).toContain('og:image" content="https://exemple.test/images/og-image.jpg"');
    expect(home).toContain('application/ld+json');
    expect(headTags(SITE, pageForPath('/login')!)).not.toContain('application/ld+json');
  });

  it('balises head : dimensions et texte alternatif de la bannière', () => {
    const home = headTags(SITE, pageForPath('/')!);
    expect(home).toContain('og:image:width" content="1200"');
    expect(home).toContain('og:image:height" content="630"');
    expect(home).toContain('og:image:alt" content="Speciarium – Votre encyclopédie');
    expect(home).toContain('twitter:image:alt" content="Speciarium – Votre encyclopédie');
  });

  it('JSON-LD ne peut pas fermer la balise script', () => {
    const page = { ...pageForPath('/')!, description: '</script><b>' };
    expect(jsonLd(SITE, page)).not.toContain('<');
    expect(headTags(SITE, page)).toContain('content="&lt;/script&gt;&lt;b&gt;"');
  });
});
