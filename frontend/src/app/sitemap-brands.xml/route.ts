import { NextResponse } from 'next/server';
import { getRequestBaseUrl } from '@/lib/request-url';
import { renderLocalizedSitemap } from '@/lib/i18n/sitemap';
import { ACTIVE_PUBLIC_LOCALES } from '@/lib/i18n/config';
import { CURATED_BRANDS, brandToSlug } from '@/lib/brands';
import { getStoreProductFacets } from '@/services/storefront.server';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

const BRANDS_LAST_MODIFIED = process.env.SITEMAP_STATIC_LAST_MODIFIED || '2026-12-06T00:00:00.000Z';

export async function GET() {
  const baseUrl = await getRequestBaseUrl();
  const facets = await getStoreProductFacets();
  const lastModified = new Date(BRANDS_LAST_MODIFIED).toISOString();

  const slugs = new Set<string>();
  for (const b of CURATED_BRANDS) {
    slugs.add(b.slug);
  }
  for (const facet of facets.brands || []) {
    if (facet.count >= 2) {
      const slug = brandToSlug(facet.value || '');
      if (slug) slugs.add(slug);
    }
  }

  const brandPages = [
    {
      pathname: '/brands',
      lastModified,
      changeFrequency: 'weekly',
      priority: '0.85',
      availableLocales: ACTIVE_PUBLIC_LOCALES,
    },
    ...Array.from(slugs).map((slug) => ({
      pathname: `/brands/${slug}`,
      lastModified,
      changeFrequency: 'weekly',
      priority: '0.8',
      availableLocales: ACTIVE_PUBLIC_LOCALES,
    })),
  ];

  const sitemap = renderLocalizedSitemap(baseUrl, brandPages);

  return new NextResponse(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
