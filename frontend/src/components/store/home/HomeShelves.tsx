import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { StarIcon, TagIcon } from '@heroicons/react/24/solid';
import CategoryIcon from '@/components/store/CategoryIcon';
import type { Product } from '@/types';
import StoreProductCard from '@/components/store/StoreProductCard';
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
  return (
    <section className="border-y border-[var(--site-line)] bg-[linear-gradient(180deg,#fbf7f0_0%,#f6eee0_100%)] py-16 text-[var(--site-ink)] lg:py-20">
      <div className="kv-container">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="kv-kicker"><StarIcon className="h-3.5 w-3.5" aria-hidden /> {t('store.featured.kicker')}</span>
            <h2 className="kv-display mt-4 text-4xl font-extrabold sm:text-5xl">{title || t('store.featured.title')}</h2>
            <p className="mt-3 max-w-xl text-[var(--site-muted)]">{subtitle || t('store.featured.text')}</p>
          </div>
          <Link href={href('/products')} className="kv-btn kv-btn-red self-start md:self-auto">{t('store.allProducts')} →</Link>
        </div>
        <div className="grid grid-cols-2 gap-4 text-[var(--site-ink)] md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          {products.slice(0, 24).map((product) => (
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
    <section className={index % 2 === 0 ? 'bg-white py-12 lg:py-14' : 'bg-[var(--site-cream)] py-12 lg:py-14'} aria-labelledby={`shelf-${category.slug}`}>
      <div className="kv-container">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-center gap-4">
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--site-ink)]/80 text-2xl shadow-[3px_3px_0_rgba(31,27,24,0.12)]"
              style={{ background: category.tone }}
              aria-hidden
            >
              <CategoryIcon slug={category.slug} className="h-7 w-7 text-[var(--site-primary)]" />
            </span>
            <div>
              <h2 id={`shelf-${category.slug}`} className="kv-display text-3xl font-extrabold text-[var(--site-ink)]">{name}</h2>
              <p className="text-sm font-semibold text-[var(--site-muted)]">{t('store.cats.items', { count: total })}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {category.children.map((child) => (
              <Link key={child.slug} href={href(categoryHref(category.slug, child.slug))} className="kv-chip">
                {t(categoryLabelKey(child.slug))}
                {childCounts[child.slug] ? <span className="text-[var(--site-muted)]">{childCounts[child.slug]}</span> : null}
              </Link>
            ))}
            <Link href={href(categoryHref(category.slug))} className="kv-btn kv-btn-red kv-btn-sm ml-1">
              {t('store.shelf.viewAll', { count: total })} <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="kv-rail -mx-1">
          {products.map((product) => (
            <StoreProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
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
  return (
    <section className="bg-[var(--site-primary)] py-12 text-white lg:py-14" aria-labelledby="shelf-sale">
      <div className="kv-container">
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-white/80 px-3 py-0.5 text-xs font-extrabold uppercase tracking-[0.18em]"><TagIcon className="h-3.5 w-3.5" aria-hidden /> {t('store.sale.kicker')}</span>
            <h2 id="shelf-sale" className="kv-display mt-3 text-4xl font-extrabold">{title}</h2>
            {subtitle ? <p className="mt-2 max-w-xl text-white/85">{subtitle}</p> : null}
          </div>
          <Link href={href('/deals')} className="kv-btn kv-btn-white self-start md:self-auto">
            {t('store.sale.cta')} <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
        <div className="kv-rail -mx-1 text-[var(--site-ink)]">
          {products.map((product) => (
            <StoreProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
