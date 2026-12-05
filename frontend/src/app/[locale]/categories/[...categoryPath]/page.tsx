import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Image from 'next/image';
import { notFound, permanentRedirect } from 'next/navigation';
import PublicLayout from '@/components/layout/PublicLayout';
import CategoryProductsClient from '@/components/categories/CategoryProductsClient';
import { toCardProducts } from '@/lib/product-card';
import CategoryIcon from '@/components/store/CategoryIcon';
import ScrollRestorer from '@/components/common/ScrollRestorer';
import ClampText from '@/components/common/ClampText';
import { STORE_CATEGORIES } from '@/lib/store-catalog';
import { CategoryService } from '@/services/category.service';
import { getStoreProductFacets, getStoreProducts } from '@/services/storefront.server';
import { getSiteUrl } from '@/lib/url';
import { withSiteName } from '@/lib/seo';
import { getLocalizedMetadataPaths, resolveRouteLocale } from '@/lib/i18n/server';
import { getAvailableTranslationLocales, hasTranslationForLocale, localizeCategoryContent, localizeProductContent } from '@/lib/i18n/content';
import { productPathSegment } from '@/lib/utils';
import { localizePublicPath, type PublicLocale } from '@/lib/i18n/config';
import { translatePublicMessage } from '@/lib/i18n/messages';
import { getCategorySeo } from '@/lib/category-seo';
import { categoryFiltersFromParams } from '@/lib/category-listing';
import type { Category, CategoryNavigationNode } from '@/types';

// Reads searchParams (pagination/filters), so it cannot be ISR-cached; the
// [locale] layout would otherwise treat it as static and fail at runtime.
export const dynamic = 'force-dynamic';

interface CategoryPathPageProps {
  params: Promise<{ locale: string; categoryPath: string[] }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

function toNavigationCategory(category: Category): CategoryNavigationNode {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    path: category.path,
    sort_order: category.sort_order,
    product_count: category.product_count,
    children: category.children?.map(toNavigationCategory),
  };
}

function categoryLabel(locale: PublicLocale, node: { slug?: string; name: string }): string {
  const key = `cat.${node.slug}`;
  const label = translatePublicMessage(locale, key);
  return label === key ? node.name : label;
}

function absoluteUrl(baseUrl: string, url?: string): string {
  if (!url) return `${baseUrl}/images/og-image.jpg`;
  return /^https?:\/\//i.test(url) ? url : `${baseUrl}${url.startsWith('/') ? url : `/${url}`}`;
}

export async function generateMetadata({ params, searchParams }: CategoryPathPageProps): Promise<Metadata> {
  try {
    const { categoryPath } = await params;
    const resolvedSearchParams = (await searchParams) || {};
    const rawPage = Array.isArray(resolvedSearchParams.page) ? resolvedSearchParams.page[0] : resolvedSearchParams.page;
    // Deep pages and filtered views repeat page 1's copy in a different order;
    // keep them crawlable but out of the index (canonical stays on the base URL).
    const isDeepPage = Math.max(1, Number.parseInt(rawPage || '1', 10) || 1) > 1;
    const FILTER_PARAMS = ['brand', 'sort_by', 'sort_dir', 'min_price', 'max_price', 'search', 'tag', 'q', 'page_size'];
    const hasFilterParams = FILTER_PARAMS.some((key) => {
      const value = resolvedSearchParams[key];
      return Array.isArray(value) ? value.some(Boolean) : Boolean(value);
    });
    const locale = await resolveRouteLocale(params);
    const path = (categoryPath || []).join('/');
    const resolved = await CategoryService.getCategoryByPath(path);
    const hasRequestedTranslation = hasTranslationForLocale(resolved.category.translations, locale);
    const category = localizeCategoryContent(resolved.category, hasRequestedTranslation ? locale : 'en');
    const urlPath = category.path ? `/categories/${category.path}` : `/categories/${path}`;
    const { canonical: localizedCanonical, languages } = await getLocalizedMetadataPaths(
      locale,
      urlPath,
      getAvailableTranslationLocales(resolved.category.translations),
    );
    const baseUrl = getSiteUrl();
    const canonical = hasRequestedTranslation ? localizedCanonical : `${baseUrl}${localizePublicPath(urlPath, 'en')}`;
    const seo = getCategorySeo(category.slug);
    const title = seo?.title || category.name;
    const description = seo?.description || category.description;
    const image = absoluteUrl(baseUrl, category.image_url);
    return {
      title,
      description,
      robots: { index: hasRequestedTranslation && !isDeepPage && !hasFilterParams, follow: true },
      openGraph: {
        title: withSiteName(title),
        description,
        type: 'website',
        url: canonical,
        images: [{ url: image, alt: seo?.h1 || category.name }],
      },
      twitter: { card: 'summary_large_image', title: withSiteName(title), description, images: [image] },
      alternates: { canonical, languages },
    };
  } catch {
    return { title: 'Category', description: 'Browse model engines, RC vehicles and kits by category.' };
  }
}

export default async function CategoryPathPage({ params, searchParams }: CategoryPathPageProps) {
  const { categoryPath } = await params;
  const locale = await resolveRouteLocale(params);
  const searchParamsResolved = await searchParams;
  const path = (categoryPath || []).join('/');

  let resolved: { category: Category; breadcrumb: Category[] } | null = null;
  try {
    resolved = await CategoryService.getCategoryByPath(path);
  } catch {
    resolved = null;
  }
  if (!resolved?.category) notFound();

  if (resolved.category.path && resolved.category.path !== path) {
    permanentRedirect(localizePublicPath(`/categories/${resolved.category.path}`, locale));
  }

  const contentLocale = hasTranslationForLocale(resolved.category.translations, locale) ? locale : 'en';
  const category = localizeCategoryContent(resolved.category, contentLocale);
  const breadcrumb = (resolved.breadcrumb || []).map((item) => localizeCategoryContent(item, contentLocale));
  const seo = getCategorySeo(category.slug);
  const label = (node: { slug?: string; name: string }) => categoryLabel(locale, node);
  const heading = locale === 'en' && seo ? seo.h1 : label(category);
  const href = (p: string) => localizePublicPath(p, locale);

  const filters = categoryFiltersFromParams(category.id, searchParamsResolved);
  const [categories, firstPage, facets] = await Promise.all([
    CategoryService.getCategories(),
    getStoreProducts(filters),
    getStoreProductFacets({ category_id: category.id, include_descendants: true }),
  ]);
  const initialPage = { ...firstPage, data: firstPage.data.map((product) => localizeProductContent(product, locale)) };

  const tree = categories.map((item) => localizeCategoryContent(item, locale)).map(toNavigationCategory);
  const findNode = (nodes: CategoryNavigationNode[], id: number): CategoryNavigationNode | null => {
    for (const node of nodes) {
      if (Number(node.id) === Number(id)) return node;
      const hit = findNode(node.children || [], id);
      if (hit) return hit;
    }
    return null;
  };
  const currentNode = findNode(tree, category.id);
  const parentNode = category.parent_id ? findNode(tree, category.parent_id) : null;
  const chipNodes = currentNode?.children?.length ? currentNode.children : (parentNode?.children || []);
  const rootSlug = breadcrumb[0]?.slug || category.slug;
  const storeCat = STORE_CATEGORIES.find((c) => c.slug === rootSlug);
  const headerTone = storeCat?.tone || '#FDF8F0';
  const rawHeroImage = category.image_url || categories.find((c) => c.slug === rootSlug)?.image_url || '';
  const heroImage = rawHeroImage.startsWith('/') ? rawHeroImage : '';
  const introText = seo?.intro[0] || category.description || '';

  const baseUrl = getSiteUrl();
  const categoryUrl = `${baseUrl}${href(`/categories/${category.path || category.slug}`)}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${categoryUrl}#collection`,
        name: seo?.h1 || category.name,
        description: seo?.description || category.description,
        url: categoryUrl,
        isPartOf: { '@id': `${baseUrl}/#website` },
        ...(category.image_url ? { primaryImageOfPage: absoluteUrl(baseUrl, category.image_url) } : {}),
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: firstPage.total,
          itemListElement: initialPage.data.map((product, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: product.name,
            url: `${baseUrl}${href(`/products/${productPathSegment(product)}`)}`,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: translatePublicMessage(locale, 'common.home'), item: `${baseUrl}${href('/')}` },
          ...breadcrumb.map((bc, idx) => ({
            '@type': 'ListItem',
            position: idx + 2,
            name: label(bc),
            item: `${baseUrl}${href(`/categories/${bc.path || bc.slug}`)}`,
          })),
        ],
      },
      ...(seo ? [{
        '@type': 'FAQPage',
        mainEntity: seo.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.q,
          acceptedAnswer: { '@type': 'Answer', text: faq.a },
        })),
      }] : []),
    ],
  };

  return (
    <PublicLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <ScrollRestorer storageKey="category-scroll-y" />
      <div className="site-page-shell min-h-screen">
        <div className="kv-container pb-6 pt-3 sm:pb-10 sm:pt-5 lg:pt-6">
          <header
            className="kv-catalog-header kv-dots px-3.5 py-2.5 sm:px-6 sm:py-5 lg:px-7 lg:py-6"
            style={{ '--kv-cat-tone': headerTone } as CSSProperties}
          >
            <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-3">
                  <nav aria-label="Breadcrumb" className="min-w-0">
                    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-[var(--site-muted)] sm:gap-x-2 sm:text-xs">
                      <li><a href={href('/')} className="hover:text-[var(--site-primary)]">{translatePublicMessage(locale, 'common.home')}</a></li>
                      {breadcrumb.map((bc) => (
                        <li key={bc.id} className="flex items-center gap-1.5 sm:gap-2">
                          <span aria-hidden className="opacity-45">/</span>
                          <a
                            href={href(`/categories/${bc.path || bc.slug}`)}
                            className={bc.id === category.id ? 'text-[var(--site-ink)]' : 'hover:text-[var(--site-primary)]'}
                          >
                            {label(bc)}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--site-ink)]/20 bg-white/85 px-2 py-0.5 text-[11px] font-extrabold text-[var(--site-ink)] sm:border-[var(--site-ink)]/75 sm:bg-[var(--site-yellow)] sm:px-2.5 sm:text-xs">
                    {firstPage.total.toLocaleString('en-US')} {translatePublicMessage(locale, 'nav.products').toLowerCase()}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center gap-2.5 sm:mt-2.5 sm:gap-3.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--site-ink)]/70 bg-white text-[var(--site-primary)] shadow-[2px_2px_0_rgba(31,27,24,0.12)] sm:h-11 sm:w-11 sm:rounded-xl sm:border-2"
                    aria-hidden
                  >
                    <CategoryIcon slug={rootSlug} className="h-4 w-4 sm:h-6 sm:w-6" />
                  </span>
                  <h1 className="kv-display min-w-0 text-xl font-extrabold leading-tight text-[var(--site-ink)] sm:text-3xl lg:text-[2.35rem]">
                    {heading}
                  </h1>
                </div>

                {introText ? (
                  <ClampText
                    text={introText}
                    mobileLines={1}
                    className="mt-1.5 max-w-3xl text-xs leading-5 text-[var(--site-muted)] sm:mt-2.5 sm:text-[15px] sm:leading-6"
                  />
                ) : null}
              </div>

              {heroImage ? (
                <div className="relative hidden h-28 w-40 shrink-0 lg:block" aria-hidden>
                  <Image
                    src={heroImage}
                    alt=""
                    fill
                    sizes="160px"
                    className="object-contain object-center mix-blend-multiply [mask-image:radial-gradient(ellipse_88%_88%_at_50%_50%,black_62%,transparent_100%)]"
                  />
                </div>
              ) : null}
            </div>

            {chipNodes.length > 0 ? (
              <div className="kv-scrollbar-none -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:mt-4 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:border-t sm:border-dashed sm:border-[var(--site-ink)]/15 sm:pt-3.5">
                {parentNode ? (
                  <a href={href(`/categories/${parentNode.path || parentNode.slug}`)} className="kv-chip">
                    ← {label(parentNode)}
                  </a>
                ) : null}
                {chipNodes.map((node) => (
                  <a
                    key={node.id}
                    href={href(`/categories/${node.path || node.slug}`)}
                    className={`kv-chip ${node.id === category.id ? 'kv-chip-active' : ''}`}
                  >
                    {label(node)}
                    {node.product_count ? <span className="opacity-60">{node.product_count}</span> : null}
                  </a>
                ))}
              </div>
            ) : null}
          </header>

          <CategoryProductsClient
            category={category}
            initialSearchParams={searchParamsResolved}
            initialPage={{ ...initialPage, data: toCardProducts(initialPage.data) }}
            initialFacets={facets}
            seoContent={
              seo ? (
                <div className="mt-12 grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
                  <section className="kv-card p-6 sm:p-8" aria-labelledby="category-guide-heading">
                    <h2 id="category-guide-heading" className="kv-display text-2xl font-extrabold">{`About ${seo.h1}`}</h2>
                    {seo.intro.slice(1).map((paragraph) => (
                      <p key={paragraph.slice(0, 24)} className="mt-4 leading-7 text-[var(--site-muted)]">{paragraph}</p>
                    ))}
                    <h3 className="kv-display mt-6 text-lg font-extrabold">How to choose</h3>
                    <ul className="mt-3 space-y-3">
                      {seo.guide.map(([title, text]) => (
                        <li key={title} className="flex gap-3 text-sm leading-6">
                          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--site-primary)]" aria-hidden />
                          <span><strong className="text-[var(--site-ink)]">{title}:</strong> <span className="text-[var(--site-muted)]">{text}</span></span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="kv-card p-6 sm:p-8" aria-labelledby="category-faq-heading">
                    <h2 id="category-faq-heading" className="kv-display text-2xl font-extrabold">{`${seo.h1}: FAQ`}</h2>
                    <div className="mt-4 divide-y-2 divide-dashed divide-[var(--site-line)]">
                      {seo.faqs.map((faq, index) => (
                        <details key={faq.q} className="group py-4" open={index === 0}>
                          <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-bold text-[var(--site-ink)]">
                            {faq.q}
                            <span className="mt-0.5 text-[var(--site-primary)] transition-transform group-open:rotate-45" aria-hidden>+</span>
                          </summary>
                          <p className="mt-2 text-sm leading-7 text-[var(--site-muted)]">{faq.a}</p>
                        </details>
                      ))}
                    </div>
                  </section>
                </div>
              ) : null
            }
          />
        </div>
      </div>
    </PublicLayout>
  );
}
