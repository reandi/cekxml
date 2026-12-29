import type { APIRoute } from 'astro';
import { SITE_URL } from '../config/site';
import { GUIDES } from '../content/guides';

export const GET: APIRoute = () => {
  const routes = [
    '/',
    '/panduan/',
    ...GUIDES.map((g) => `/panduan/${g.slug}/`),
    '/privasi/',
    '/tentang/',
  ];

  const today = new Date().toISOString().slice(0, 10);
  const items = routes
    .map(
      (route) =>
        `  <url>\n    <loc>${SITE_URL}${route}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`,
    )
    .join('\n');

  const body = `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
