// Génère les pages publiques statiques (SEO) à partir du build Vite :
//  - index.html        : landing pré-rendue + balises SEO de l'accueil
//  - login/, signup/   : coquille SPA avec leurs balises SEO
//  - spa.html          : coquille des routes privées (noindex), fallback nginx
//  - robots.txt, sitemap.xml
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssrDir = join(root, 'dist-ssr');

const ssr = await import(pathToFileURL(join(ssrDir, 'prerender.js')).href);
const siteUrl = ssr.normalizeSiteUrl(process.env.SITE_URL);
const template = await readFile(join(dist, 'index.html'), 'utf8');

const withHead = (html, tags) => html.replace(/<title>.*?<\/title>/s, tags);

for (const page of ssr.PUBLIC_PAGES) {
  let html = withHead(template, ssr.headTags(siteUrl, page));
  if (page.path === '/') {
    html = html.replace('<div id="root"></div>', `<div id="root">${ssr.renderLanding()}</div>`);
  }
  const file = page.path === '/' ? join(dist, 'index.html') : join(dist, page.path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

await writeFile(join(dist, 'spa.html'),
  withHead(template, '<title>Speciarium</title>\n    <meta name="robots" content="noindex, nofollow" />'));
await writeFile(join(dist, 'robots.txt'), ssr.robotsTxt(siteUrl));
await writeFile(join(dist, 'sitemap.xml'), ssr.sitemapXml(siteUrl));
await rm(ssrDir, { recursive: true, force: true });
console.log(`Pages publiques générées pour ${siteUrl}`);
