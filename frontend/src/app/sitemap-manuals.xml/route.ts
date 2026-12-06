import { NextResponse } from 'next/server';
import { getRequestBaseUrl } from '@/lib/request-url';
import { renderLocalizedSitemap } from '@/lib/i18n/sitemap';
import { ACTIVE_PUBLIC_LOCALES } from '@/lib/i18n/config';
import { getPublicManualsServer } from '@/services/manual.server';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

const MANUALS_LAST_MODIFIED = process.env.SITEMAP_STATIC_LAST_MODIFIED || '2026-12-06T00:00:00.000Z';

export async function GET() {
  const baseUrl = await getRequestBaseUrl();
  const payload = await getPublicManualsServer();
  const manuals = payload.manuals || [];
  const lastModified = new Date(MANUALS_LAST_MODIFIED).toISOString();

  const manualPages = manuals
    .filter((m) => m && m.slug)
    .map((m) => ({
      pathname: `/manuals/${m.slug}`,
      lastModified,
      changeFrequency: 'monthly',
      priority: m.language === 'EN' ? '0.8' : '0.7',
      availableLocales: ACTIVE_PUBLIC_LOCALES,
    }));

  const sitemap = renderLocalizedSitemap(baseUrl, manualPages);

  return new NextResponse(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
