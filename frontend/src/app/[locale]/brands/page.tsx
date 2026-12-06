import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRightIcon, DocumentTextIcon, SparklesIcon } from '@heroicons/react/24/outline';
import PublicLayout from '@/components/layout/PublicLayout';
import {
  CURATED_BRANDS,
  brandToSlug,
  buildFallbackBrandProfile,
  type BrandProfile,
} from '@/lib/brands';
import { DEFAULT_OG_IMAGES, SITE_NAME } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import { localizePublicPath } from '@/lib/i18n/config';
import { getLocalizedMetadataPaths, resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { getStoreProductFacets } from '@/services/storefront.server';
import { getPublicManualsServer } from '@/services/manual.server';

export const revalidate = 600;

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const { canonical, languages } = await getLocalizedMetadataPaths(await resolveRouteLocale(params), '/brands');
  const title = 'Model Engine & RC Brands (TOYAN, CISON, ENJOMOR, RETROL, HOWIN) | Kavten';
  const description =
    'Shop working model engines, Stirling engines, live steam kits, and RC models by brand — TOYAN, CISON, ENJOMOR, RETROL, HOWIN, TECHING, SEMTO, KACIO, YU XIANG and more.';
  return {
    title: { absolute: title },
    description,
    keywords:
      'TOYAN engines, CISON V8 engine, ENJOMOR Stirling engine, RETROL steam engine, HOWIN L6-210, TECHING metal engine kit, SEMTO ST-NF2, KACIO marine steam, model engine brands',
    alternates: { canonical, languages },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: 'website',
      images: DEFAULT_OG_IMAGES,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: DEFAULT_OG_IMAGES.map((img) => img.url),
    },
  };
}

interface ResolvedBrandCard {
  profile: BrandProfile;
  productCount: number;
  manualCount: number;
}

export default async function BrandsDirectoryPage({ params }: { params: LocaleRouteParams }) {
  const locale = await resolveRouteLocale(params);
  const href = (p: string) => localizePublicPath(p, locale);
  const baseUrl = getSiteUrl();

  const [facets, manualsPayload] = await Promise.all([
    getStoreProductFacets(),
    getPublicManualsServer(),
  ]);

  const countBySlug = new Map<string, { rawName: string; count: number }>();
  for (const facet of facets.brands || []) {
    const clean = String(facet.value || '').trim();
    if (!clean || facet.count <= 0) continue;
    const slug = brandToSlug(clean);
    if (!slug) continue;
    const prev = countBySlug.get(slug);
    countBySlug.set(slug, {
      rawName: prev ? prev.rawName : clean,
      count: (prev?.count || 0) + facet.count,
    });
  }

  const manualsByBrandSlug = new Map<string, number>();
  for (const m of manualsPayload.manuals || []) {
    const slug = brandToSlug(m.brand || '');
    if (slug) manualsByBrandSlug.set(slug, (manualsByBrandSlug.get(slug) || 0) + 1);
  }

  const seen = new Set<string>();
  const cards: ResolvedBrandCard[] = [];

  for (const profile of CURATED_BRANDS) {
    seen.add(profile.slug);
    const live = countBySlug.get(profile.slug);
    const productCount = live?.count || 0;
    const manualCount = manualsByBrandSlug.get(profile.slug) || 0;
    if (productCount > 0 || manualCount > 0) {
      cards.push({ profile, productCount, manualCount });
    }
  }

  for (const [slug, info] of countBySlug.entries()) {
    if (seen.has(slug) || info.count < 2) continue;
    cards.push({
      profile: buildFallbackBrandProfile(info.rawName),
      productCount: info.count,
      manualCount: manualsByBrandSlug.get(slug) || 0,
    });
  }

  const specialtyBrands = cards
    .filter((c) => c.profile.slug !== 'kavten')
    .sort((a, b) => {
      if (Boolean(a.profile.featured) !== Boolean(b.profile.featured)) {
        return a.profile.featured ? -1 : 1;
      }
      return b.productCount - a.productCount;
    });
  const houseBrand = cards.find((c) => c.profile.slug === 'kavten');
  const allOrdered = houseBrand ? [...specialtyBrands, houseBrand] : specialtyBrands;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${baseUrl}/brands#webpage`,
        url: `${baseUrl}/brands`,
        name: 'Model Engine & RC Brands at Kavten',
        description:
          'Browse working model engine, Stirling, live steam, and RC brands carried at Kavten.',
        isPartOf: { '@id': `${baseUrl}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: allOrdered.length,
          itemListElement: allOrdered.map((item, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: item.profile.name,
            url: `${baseUrl}/brands/${item.profile.slug}`,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'Brands', item: `${baseUrl}/brands` },
        ],
      },
    ],
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="bg-[var(--site-bg)] pb-16">
        <section className="border-b border-[#e5d9c6] bg-gradient-to-b from-[#fdf9f2] to-[#f8f1e5] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="kv-container">
            <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs font-semibold text-[var(--site-muted)]">
              <Link href={href('/')} className="hover:text-[var(--site-ink)]">Home</Link>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--site-ink)]">Brands</span>
            </nav>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3d2ba] bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
              <SparklesIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Engine Makers &amp; Partner Brands
            </span>
            <h1 className="kv-display mt-3 text-3xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-5xl">
              Shop Model Engines &amp; Kits by Brand
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
              Explore every specialist manufacturer carried at Kavten — from CNC-machined four-stroke gasoline and nitro V8 engines to collector brass live steam plants, Stirling models, and GPS scale RC helicopters.
            </p>
          </div>
        </section>

        <section className="kv-container mt-10 px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {specialtyBrands.map(({ profile, productCount, manualCount }) => (
              <Link
                key={profile.slug}
                href={href(`/brands/${profile.slug}`)}
                className="group flex flex-col justify-between rounded-2xl border-2 border-[var(--site-ink)]/12 bg-white p-6 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.22)] transition-all hover:-translate-y-0.5 hover:border-[var(--site-primary)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="kv-display text-2xl font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                      {profile.name}
                    </h2>
                    <span className="shrink-0 rounded-full border border-[#e5d8c3] bg-[#fbf7f0] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--site-ink)]">
                      {productCount} items
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[var(--site-primary)]">
                    {profile.specialty}
                  </p>
                  <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[var(--site-muted)]">
                    {profile.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#f0e7d8] pt-3.5 text-xs font-extrabold">
                  {manualCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <DocumentTextIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {manualCount} Official PDF{manualCount === 1 ? '' : 's'}
                    </span>
                  ) : (
                    <span className="text-[var(--site-muted)]">Worldwide tracked shipping</span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                    Explore
                    <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {houseBrand ? (
            <div className="mt-8">
              <Link
                href={href(`/brands/${houseBrand.profile.slug}`)}
                className="group flex flex-col justify-between gap-4 rounded-2xl border-2 border-[var(--site-ink)] bg-[#fffaf2] p-6 shadow-[4px_4px_0_var(--site-ink)] transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center"
              >
                <div className="max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[var(--site-primary)] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
                      House Collection
                    </span>
                    <span className="font-mono text-xs font-bold text-[var(--site-muted)]">
                      {houseBrand.productCount} products
                    </span>
                  </div>
                  <h2 className="kv-display mt-2 text-2xl font-extrabold text-[var(--site-ink)]">
                    Kavten Curated Kits, STEM Models &amp; Spare Parts
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--site-muted)]">
                    {houseBrand.profile.description}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--site-ink)] px-4 py-2.5 text-xs font-extrabold text-white transition-colors group-hover:bg-[var(--site-primary)]">
                  <span>Browse Collection</span>
                  <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </PublicLayout>
  );
}
