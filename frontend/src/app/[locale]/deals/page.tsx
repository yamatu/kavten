import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeftIcon, ArrowRightIcon, TagIcon } from '@heroicons/react/24/outline';
import PublicLayout from '@/components/layout/PublicLayout';
import StoreProductCard from '@/components/store/StoreProductCard';
import { buildStaticPageMetadata } from '@/lib/seo';
import { localizePublicPath } from '@/lib/i18n/config';
import { localizeProductContent } from '@/lib/i18n/content';
import { translatePublicMessage } from '@/lib/i18n/messages';
import { toCardProduct } from '@/lib/product-card';
import { resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { getDeals, getMerchandising } from '@/services/storefront.server';

// Reads searchParams (pagination), so it cannot be ISR-cached; the backend
// deals endpoint is Redis-cached, which keeps this cheap.
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 24;
const TITLE = 'Deals & Sale – Model Engines, Stirling Engines and RC Kits';
const DESCRIPTION =
  'Current Kavten deals: discounted working model engines, Stirling and steam engines, RC vehicles and 3D metal kits. Prices update automatically when an offer ends.';

type SearchParams = Promise<{ page?: string | string[] }>;

function pageNumber(raw?: string | string[]) {
  const n = Number.parseInt(Array.isArray(raw) ? raw[0] : raw || '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export async function generateMetadata({ searchParams }: { params: LocaleRouteParams; searchParams: SearchParams }): Promise<Metadata> {
  const page = pageNumber((await searchParams).page);
  const deals = await getDeals(page, PAGE_SIZE);
  const meta = buildStaticPageMetadata(page > 1 ? `/deals?page=${page}` : '/deals', page > 1 ? `${TITLE} (page ${page})` : TITLE, DESCRIPTION);
  // An empty deals page is thin content: keep it out of the index until
  // there is something on sale.
  if (deals.data.length === 0) {
    meta.robots = { index: false, follow: true };
  }
  return meta;
}

export default async function DealsPage({ params, searchParams }: { params: LocaleRouteParams; searchParams: SearchParams }) {
  const locale = await resolveRouteLocale(params);
  const t = (key: string, vars?: Record<string, string | number>) => translatePublicMessage(locale, key, vars);
  const page = pageNumber((await searchParams).page);
  const [deals, merch] = await Promise.all([getDeals(page, PAGE_SIZE), getMerchandising()]);
  const products = deals.data.map((p) => toCardProduct(localizeProductContent(p, locale)));
  const href = (path: string) => localizePublicPath(path, locale);
  // Titles typed in the admin are English; other languages use the built-in copy.
  const heading = (locale === 'en' && merch?.home.sale.title) || t('store.sale.title');
  const subtitle = (locale === 'en' && merch?.home.sale.subtitle) || t('store.sale.text');

  return (
    <PublicLayout>
      <section className="bg-[var(--site-primary)] py-10 text-white sm:py-12">
        <div className="kv-container">
          <nav aria-label="Breadcrumb" className="text-sm text-white/80">
            <Link href={href('/')} className="hover:underline">{t('common.home')}</Link> <span aria-hidden>/</span> <span>{t('store.deals.breadcrumb')}</span>
          </nav>
          <h1 className="kv-display mt-3 text-3xl font-extrabold sm:text-5xl">{heading}</h1>
          <p className="mt-2 max-w-2xl text-white/90">{subtitle}</p>
          {deals.total > 0 ? (
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border-2 border-white/80 px-3 py-1 text-sm font-bold">
              <TagIcon className="h-4 w-4" aria-hidden /> {t('store.deals.count', { count: deals.total })}
            </p>
          ) : null}
        </div>
      </section>
      <section className="bg-[var(--site-cream)] py-8 sm:py-10">
        <div className="kv-container">
          {products.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[var(--site-line)] bg-white p-8 text-center sm:p-10">
              <p className="text-lg font-semibold text-[var(--site-ink)]">{t('store.deals.emptyTitle')}</p>
              <p className="mt-1 text-[var(--site-muted)]">{t('store.deals.emptyText')}</p>
              <Link href={href('/products')} className="kv-btn kv-btn-red mt-5 inline-flex">{t('store.deals.browse')}</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
              {products.map((product, i) => (
                <StoreProductCard key={product.id} product={product} priority={i < 4} />
              ))}
            </div>
          )}
          {deals.total_pages > 1 ? (
            <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Pagination">
              {page > 1 ? (
                <Link href={href(page === 2 ? '/deals' : `/deals?page=${page - 1}`)} className="kv-btn kv-btn-white kv-btn-sm">
                  <ArrowLeftIcon className="h-4 w-4" aria-hidden /> {t('store.pager.prev')}
                </Link>
              ) : null}
              <span className="px-3 text-sm font-semibold text-[var(--site-muted)]">{t('store.pager.pageOf', { page, total: deals.total_pages })}</span>
              {page < deals.total_pages ? (
                <Link href={href(`/deals?page=${page + 1}`)} className="kv-btn kv-btn-white kv-btn-sm">
                  {t('store.pager.next')} <ArrowRightIcon className="h-4 w-4" aria-hidden />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </section>
    </PublicLayout>
  );
}
