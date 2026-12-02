/** Point d'entrée SSR utilisé uniquement au build pour pré-rendre la landing. */
import './i18n';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Landing } from './pages/Landing';

export { PUBLIC_PAGES, headTags, normalizeSiteUrl, robotsTxt, sitemapXml } from './seo/pages';

export function renderLanding(): string {
  return renderToString(<StaticRouter location="/"><Landing /></StaticRouter>);
}
