import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  BookOpenIcon,
  CheckCircleIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import PublicLayout from '@/components/layout/PublicLayout';
import StoreProductCard from '@/components/store/StoreProductCard';
import {
  brandToSlug,
  buildFallbackBrandProfile,
  getCuratedBrandBySlug,
  getRelatedGuidesForContext,
  type BrandProfile,
} from '@/lib/brands';
import { DEFAULT_OG_IMAGES, SITE_NAME } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import { productPathSegment } from '@/lib/utils';
import { localizePublicPath } from '@/lib/i18n/config';
import { getLocalizedMetadataPaths, resolveRouteLocale } from '@/lib/i18n/server';
import { getStoreProductFacets, getStoreProducts } from '@/services/storefront.server';
import { getPublicManualsServer } from '@/services/manual.server';

export const revalidate = 600;
const PAGE_SIZE = 24;

async function resolveBrand(slug: string): Promise<{ profile: BrandProfile; queryBrand: string } | null> {
  const cleanSlug = brandToSlug(slug);
  if (!cleanSlug) return null;

  const curated = getCuratedBrandBySlug(cleanSlug);
  const facets = await getStoreProductFacets();
  const matchedFacet = (facets.brands || []).find((b) => brandToSlug(b.value) === cleanSlug);

  if (curated) {
    return {
      profile: curated,
      queryBrand: matchedFacet?.value || curated.name,
    };
  }
  if (matchedFacet && matchedFacet.count > 0) {
    return {
      profile: buildFallbackBrandProfile(matchedFacet.value),
      queryBrand: matchedFacet.value,
    };
  }
  return null;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const locale = await resolveRouteLocale(params);
  const resolved = await resolveBrand(slug);
  if (!resolved) {
    return { title: 'Brand Not Found', robots: { index: false, follow: false } };
  }

  const pageNum = Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1);
  const { profile } = resolved;
  const path = pageNum > 1 ? `/brands/${profile.slug}?page=${pageNum}` : `/brands/${profile.slug}`;
  const { canonical, languages } = await getLocalizedMetadataPaths(locale, `/brands/${profile.slug}`);
  const canonicalWithPage = pageNum > 1 ? `${canonical}?page=${pageNum}` : canonical;

  const baseTitle = `${profile.name} Model Engines, Kits & Spare Parts`;
  const title = pageNum > 1 ? `${baseTitle} — Page ${pageNum}` : baseTitle;
  const description = `${profile.tagline}. ${profile.description.slice(0, 155)}`.slice(0, 160);

  return {
    title,
    description,
    keywords: `${profile.name}, ${profile.name} engine, ${profile.name} model engine, ${profile.name} kit, ${profile.name} spare parts, ${profile.specialty}, Kavten`,
    alternates: { canonical: canonicalWithPage, languages: pageNum > 1 ? undefined : languages },
    openGraph: {
      title: `${title} | ${SITE_NAME}`,
      description,
      url: `${getSiteUrl()}${path}`,
      siteName: SITE_NAME,
      type: 'website',
      images: DEFAULT_OG_IMAGES,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ${SITE_NAME}`,
      description,
      images: DEFAULT_OG_IMAGES.map((img) => img.url),
    },
  };
}

export default async function BrandDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const locale = await resolveRouteLocale(params);
  const resolved = await resolveBrand(slug);
  if (!resolved) {
    notFound();
  }

  const { profile, queryBrand } = resolved;
  const requestedPage = Math.max(1, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1);
  const href = (p: string) => localizePublicPath(p, locale);
  const baseUrl = getSiteUrl();
  const brandUrl = `${baseUrl}/brands/${profile.slug}`;

  const [productPage, manualsPayload] = await Promise.all([
    getStoreProducts({ brand: queryBrand, page: requestedPage, page_size: PAGE_SIZE }),
    getPublicManualsServer(),
  ]);

  const products = productPage.data || [];
  const totalProducts = productPage.total || products.length;
  const totalPages = Math.max(1, productPage.total_pages || Math.ceil(totalProducts / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const brandManuals = (manualsPayload.manuals || []).filter(
    (m) => brandToSlug(m.brand || '') === profile.slug,
  );
  const englishManuals = brandManuals.filter((m) => m.language === 'EN');
  const featuredManuals = (englishManuals.length > 0 ? englishManuals : brandManuals).slice(0, 8);
  const relatedGuides = getRelatedGuidesForContext(
    `${profile.name} ${profile.specialty} ${profile.tagline} ${profile.description}`,
    3,
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${brandUrl}#webpage`,
        url: brandUrl,
        name: `${profile.name} Model Engines, Kits & Spare Parts`,
        description: profile.description,
        isPartOf: { '@id': `${baseUrl}/#website` },
        about: {
          '@type': 'Brand',
          name: profile.name,
          url: brandUrl,
          description: profile.tagline,
        },
        ...(products.length > 0
          ? {
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: totalProducts,
                itemListElement: products.map((p, idx) => ({
                  '@type': 'ListItem',
                  position: (currentPage - 1) * PAGE_SIZE + idx + 1,
                  name: p.name,
                  url: `${baseUrl}/products/${productPathSegment(p)}`,
                })),
              },
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'Brands', item: `${baseUrl}/brands` },
          { '@type': 'ListItem', position: 3, name: profile.name, item: brandUrl },
        ],
      },
      ...(profile.faqs.length > 0
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: profile.faqs.map((faq) => ({
                '@type': 'Question',
                name: faq.question,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: faq.answer,
                },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="bg-[var(--site-bg)] pb-16">
        {/* Brand Hero */}
        <section className="border-b border-[#e5d9c6] bg-gradient-to-b from-[#fdf9f2] to-[#f8f1e5] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="kv-container">
            <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--site-muted)]">
              <Link href={href('/')} className="hover:text-[var(--site-ink)]">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href={href('/brands')} className="hover:text-[var(--site-ink)]">Brands</Link>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--site-ink)]">{profile.name}</span>
            </nav>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_0.9fr] lg:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[var(--site-ink)] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
                    {profile.specialty}
                  </span>
                  <span className="rounded-full border border-[#e3d3bc] bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--site-ink)]">
                    {totalProducts} product{totalProducts === 1 ? '' : 's'}
                  </span>
                  {brandManuals.length > 0 ? (
                    <a
                      href="#brand-manuals"
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      <DocumentTextIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {brandManuals.length} Official PDF Manuals
                    </a>
                  ) : null}
                </div>

                <h1 className="kv-display mt-3 text-3xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-5xl">
                  {profile.name} Engines, Kits &amp; Parts
                </h1>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
                  {profile.description}
                </p>
              </div>

              {profile.highlights.length > 0 ? (
                <div className="rounded-2xl border-2 border-[var(--site-ink)]/12 bg-white p-5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                    Why Builders Choose {profile.name}
                  </h2>
                  <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--site-ink)]/90 sm:text-sm">
                    {profile.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--site-primary)]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <div className="kv-container mt-10 space-y-12 px-4 sm:px-6 lg:px-8">
          {/* Product Grid */}
          <section>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                {profile.name} Catalog
                {totalPages > 1 ? ` (Page ${currentPage} of ${totalPages})` : ''}
              </h2>
              <Link
                href={href(`/products?brand=${encodeURIComponent(queryBrand)}`)}
                className="text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm"
              >
                Open with advanced filters &rarr;
              </Link>
            </div>

            {products.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                {products.map((product, idx) => (
                  <StoreProductCard key={product.id} product={product} priority={idx < 4} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#e4d7c3] bg-white p-10 text-center text-sm text-[var(--site-muted)]">
                No active products found for {profile.name} right now.{' '}
                <Link href={href('/products')} className="font-bold text-[var(--site-primary)] hover:underline">
                  Browse all products
                </Link>
                .
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 ? (
              <nav aria-label="Brand catalog pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={href(currentPage - 1 === 1 ? `/brands/${profile.slug}` : `/brands/${profile.slug}?page=${currentPage - 1}`)}
                    className="rounded-xl border border-[#d8cbb7] bg-white px-4 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                  >
                    &larr; Previous
                  </Link>
                ) : null}
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                  .map((p) => (
                    <Link
                      key={p}
                      href={href(p === 1 ? `/brands/${profile.slug}` : `/brands/${profile.slug}?page=${p}`)}
                      aria-current={p === currentPage ? 'page' : undefined}
                      className={`rounded-xl border px-3.5 py-2 font-mono text-xs font-bold ${
                        p === currentPage
                          ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white'
                          : 'border-[#d8cbb7] bg-white text-[var(--site-ink)] hover:border-[var(--site-primary)]'
                      }`}
                    >
                      {p}
                    </Link>
                  ))}
                {currentPage < totalPages ? (
                  <Link
                    href={href(`/brands/${profile.slug}?page=${currentPage + 1}`)}
                    className="rounded-xl border border-[#d8cbb7] bg-white px-4 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                  >
                    Next &rarr;
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </section>

          {/* Official Brand PDF Manuals */}
          {featuredManuals.length > 0 ? (
            <section id="brand-manuals" className="scroll-mt-24">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                    Official {profile.name} PDF Manuals &amp; Wiring Diagrams
                  </h2>
                  <p className="mt-1 text-xs text-[var(--site-muted)] sm:text-sm">
                    Free factory operating manuals, exploded views, and starter wiring sheets hosted on Kavten.
                  </p>
                </div>
                <Link
                  href={href(`/manuals?q=${encodeURIComponent(profile.name)}`)}
                  className="text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm"
                >
                  View all {brandManuals.length} {profile.name} PDFs &rarr;
                </Link>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#e4d7c3] bg-white">
                <ul className="divide-y divide-[#eee5d6]">
                  {featuredManuals.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-[#fdfaf4] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    >
                      <div className="min-w-0">
                        <Link
                          href={href(`/manuals/${m.slug}`)}
                          className="block truncate text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)] hover:underline"
                        >
                          {m.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--site-muted)]">
                          <span className="font-mono font-bold text-[var(--site-ink)]">{m.model_code}</span>
                          <span>·</span>
                          <span>{m.language === 'CN' ? '中文 CN' : 'English EN'}</span>
                          {m.pages > 0 ? (
                            <>
                              <span>·</span>
                              <span>{m.pages} pages</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={href(`/manuals/${m.slug}`)}
                          className="rounded-lg border border-[#d6c7b0] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                        >
                          Details
                        </Link>
                        <a
                          href={m.preview_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--site-ink)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--site-primary)]"
                        >
                          <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>PDF</span>
                        </a>
                        <a
                          href={m.download_url}
                          aria-label={`Download ${m.title}`}
                          className="inline-flex items-center justify-center rounded-lg border border-[#d6c7b0] bg-white p-1.5 text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                        >
                          <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {/* Related Technical Guides */}
          <section>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                {profile.name} Buying, Setup &amp; Tuning Guides
              </h2>
              <Link href={href('/blog')} className="text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm">
                All workshop guides &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {relatedGuides.map((g) => (
                <Link
                  key={g.slug}
                  href={href(`/blog/${g.slug}`)}
                  className="group flex flex-col justify-between rounded-2xl border border-[#e4d7c3] bg-white p-5 transition-all hover:border-[var(--site-primary)] hover:shadow-md"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
                      <BookOpenIcon className="h-3 w-3" aria-hidden="true" />
                      {g.badge}
                    </span>
                    <h3 className="mt-2.5 text-sm font-bold leading-snug text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                      {g.title}
                    </h3>
                  </div>
                  <span className="mt-4 text-xs font-extrabold text-[var(--site-primary)]">
                    Read guide &rarr;
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Brand FAQ */}
          {profile.faqs.length > 0 ? (
            <section>
              <h2 className="kv-display mb-4 text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                Frequently Asked Questions about {profile.name}
              </h2>
              <div className="space-y-3">
                {profile.faqs.map((faq) => (
                  <details
                    key={faq.question}
                    className="group rounded-2xl border border-[#e4d7c3] bg-white p-5 open:border-[var(--site-ink)]/40"
                  >
                    <summary className="cursor-pointer list-none text-sm font-extrabold text-[var(--site-ink)] sm:text-base">
                      {faq.question}
                    </summary>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--site-muted)]">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </PublicLayout>
  );
}
