import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { StarIcon, TagIcon } from '@heroicons/react/24/solid';
import CategoryIcon from '@/components/store/CategoryIcon';
import type { Product } from '@/types';
import StoreProductCard from '@/components/store/StoreProductCard';
import ShelfRail from '@/components/store/home/ShelfRail';
import { categoryHref, categoryLabelKey, type StoreCategory } from '@/lib/store-catalog';

type T = (key: string, vars?: Record<string, string | number>) => string;

export function FeaturedGrid({
  t,
  href,
  products,
  title,
  subtitle,
}: {
  t: T;
  href: (p: string) => string;
  products: Product[];
  title?: string;
  subtitle?: string;
}) {
  if (products.length === 0) return null;
  // Full rows only (2 per row on phones, 4 from tablet up) so the grid never
  // ends with a lonely card when the window gets narrower.
  const shown = products.length >= 4 ? products.slice(0, Math.min(24, Math.floor(products.length / 4) * 4)) : products;
  return (
    <section className="border-y border-[var(--site-line)] bg-[linear-gradient(180deg,rgba(251,247,240,0.25)_0%,rgba(246,238,224,0.45)_100%)] py-12 text-[var(--site-ink)] sm:py-16 lg:py-20">
      <div className="kv-container">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="kv-kicker"><StarIcon className="h-3.5 w-3.5" aria-hidden /> {t('store.featured.kicker')}</span>
            <h2 className="kv-display mt-4 text-3xl font-extrabold sm:text-5xl">{title || t('store.featured.title')}</h2>
            <p className="mt-3 max-w-xl text-[var(--site-muted)]">{subtitle || t('store.featured.text')}</p>
          </div>
          <Link href={href('/products')} className="kv-btn kv-btn-red self-start md:self-auto">{t('store.allProducts')} →</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 text-[var(--site-ink)] sm:gap-4 md:grid-cols-4 lg:gap-5">
          {shown.map((product) => (
            <StoreProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function CategoryShelf({
  t,
  href,
  category,
  products,
  total,
  childCounts,
  index,
}: {
  t: T;
  href: (p: string) => string;
  category: StoreCategory;
  products: Product[];
  total: number;
  childCounts: Record<string, number>;
  index: number;
}) {
  if (products.length === 0) return null;
  const name = t(categoryLabelKey(category.slug));
  return (
    <section className={index % 2 === 0 ? 'bg-white/62 py-12 lg:py-14' : 'bg-transparent py-12 lg:py-14'} aria-labelledby={`shelf-${category.slug}`}>
      <div className="kv-container">
        {/* Row 1: icon + title on the left, "View all" pinned to the right. */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--site-ink)]/80 shadow-[3px_3px_0_rgba(31,27,24,0.12)] sm:h-14 sm:w-14 sm:rounded-2xl"
              style={{ background: category.tone }}
              aria-hidden
            >
              <CategoryIcon slug={category.slug} className="h-6 w-6 text-[var(--site-primary)] sm:h-7 sm:w-7" />
            </span>
            <div className="min-w-0">
              <h2 id={`shelf-${category.slug}`} className="kv-display text-2xl font-extrabold leading-tight text-[var(--site-ink)] sm:whitespace-nowrap sm:text-3xl">{name}</h2>
              <p className="text-sm font-semibold text-[var(--site-muted)]">{t('store.cats.items', { count: total })}</p>
            </div>
          </div>
          <Link href={href(categoryHref(category.slug))} className="kv-btn kv-btn-red kv-btn-sm shrink-0 whitespace-nowrap">
            {t('store.shelf.viewAll', { count: total })} <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
        {/* Row 2: sub-category chips. Wrap on tablet/desktop, swipe sideways on phones. */}
        {category.children.length > 0 ? (
          <div className="kv-scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {category.children.map((child) => (
              <Link key={child.slug} href={href(categoryHref(category.slug, child.slug))} className="kv-chip whitespace-nowrap">
                {t(categoryLabelKey(child.slug))}
                {childCounts[child.slug] ? <span className="text-[var(--site-muted)]">{childCounts[child.slug]}</span> : null}
              </Link>
            ))}
          </div>
        ) : null}
        <ShelfRail className="-mx-1 mt-6" prevLabel={t('store.pager.prev')} nextLabel={t('store.pager.next')}>
          {products.map((product) => (
            <StoreProductCard key={product.id} product={product} />
          ))}
        </ShelfRail>
      </div>
    </section>
  );
}

/** Largest whole-percent discount among the given products (0 when none). */
function maxPercentOff(products: Product[]): number {
  let best = 0;
  for (const p of products) {
    const price = Number(p.price);
    const compare = Number(p.compare_price);
    if (price > 0 && compare > price) {
      best = Math.max(best, Math.round(((compare - price) / compare) * 100));
    }
  }
  return best;
}

/** Discounted products (automatic promotions and manual compare prices). */
export function SaleShelf({
  t,
  href,
  products,
  title,
  subtitle,
}: {
  t: T;
  href: (p: string) => string;
  products: Product[];
  title: string;
  subtitle?: string;
}) {
  if (products.length === 0) return null;
  const upTo = maxPercentOff(products);
  return (
    <section className="bg-white/62 py-10 lg:py-14" aria-labelledby="shelf-sale">
      <div className="kv-container">
        <div className="relative overflow-hidden rounded-[var(--site-radius-lg)] border-2 border-[var(--site-ink)]/85 bg-[linear-gradient(135deg,#fffaf7_0%,#fdebe8_100%)] px-4 pb-4 pt-7 text-[var(--site-ink)] shadow-[6px_6px_0_rgba(31,27,24,0.1)] sm:px-7 sm:pb-6 sm:pt-9 lg:px-10 lg:pb-8 lg:pt-11">
          <div className="kv-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="absolute inset-x-0 top-0 h-1.5 bg-[var(--site-primary)]" aria-hidden />
          <div className="relative">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--site-primary)] px-3 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-white">
                    <TagIcon className="h-3.5 w-3.5" aria-hidden /> {t('store.sale.kicker')}
                  </span>
                  {upTo >= 5 ? (
                    <span className="inline-flex -rotate-2 items-center rounded-full border-2 border-[var(--site-ink)]/85 bg-[var(--site-yellow)] px-3 py-0.5 text-xs font-extrabold shadow-[2px_2px_0_rgba(31,27,24,0.16)]">
                      {t('store.sale.upTo', { pct: upTo })}
                    </span>
                  ) : null}
                </div>
                <h2 id="shelf-sale" className="kv-display mt-3 text-3xl font-extrabold sm:text-4xl">{title}</h2>
                {subtitle ? <p className="mt-2 max-w-xl text-[var(--site-muted)]">{subtitle}</p> : null}
              </div>
              <Link href={href('/deals')} className="kv-btn kv-btn-red self-start md:self-auto">
                {t('store.sale.cta')} <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
            <ShelfRail className="-mx-1" prevLabel={t('store.pager.prev')} nextLabel={t('store.pager.next')}>
              {products.map((product) => (
                <StoreProductCard key={product.id} product={product} />
              ))}
            </ShelfRail>
          </div>
        </div>
      </div>
    </section>
  );
}
