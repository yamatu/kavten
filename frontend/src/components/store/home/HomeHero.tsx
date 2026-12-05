import Link from 'next/link';
import { ArrowRightIcon, GlobeAltIcon, Squares2X2Icon, CubeIcon } from '@heroicons/react/24/outline';
import type { Product } from '@/types';
import { formatCurrency, productPathSegment } from '@/lib/utils';
import { STORE_CATEGORIES, categoryHref } from '@/lib/store-catalog';
import HeroSpotlight, { type SpotlightPick } from '@/components/store/home/HeroSpotlight';

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Homepage first screen.
 *   phone  (<768):  text block, compact stats strip, then the showcase
 *   tablet (≥768):  two columns, smaller headline so nothing wraps awkwardly
 *   desktop(≥1024): two columns, full-size headline
 */
export default function HomeHero({ t, href, products, total }: { t: T; href: (p: string) => string; products: Product[]; total: number }) {
  const picks: SpotlightPick[] = products
    .filter((p) => p.image_urls?.length)
    .slice(0, 4)
    .map((p) => {
      const onSale = !!p.compare_price && p.compare_price > p.price && p.price > 0;
      return {
        id: p.id,
        name: p.name,
        image: p.image_urls[0],
        href: href(`/products/${productPathSegment(p)}`),
        price: formatCurrency(p.price),
        compare: onSale ? formatCurrency(Number(p.compare_price)) : undefined,
        pct: onSale ? Math.round(((Number(p.compare_price) - p.price) / Number(p.compare_price)) * 100) : undefined,
      };
    });

  const stats = [
    { icon: CubeIcon, value: total > 0 ? `${total.toLocaleString('en-US')}+` : '1,500+', label: t('store.hero.stat1') },
    { icon: Squares2X2Icon, value: String(STORE_CATEGORIES.length), label: t('store.hero.stat2') },
    { icon: GlobeAltIcon, value: '', label: t('store.hero.stat3') },
  ];

  return (
    <section className="kv-dots relative overflow-hidden border-b border-[var(--site-line)] bg-[var(--site-cream)]">
      <div className="kv-container grid items-center gap-8 py-7 sm:py-10 md:grid-cols-[1.05fr_1fr] md:gap-10 lg:gap-16 lg:py-14">
        <div className="min-w-0">
          <span className="kv-kicker">
            <span className="h-2 w-2 rounded-full bg-[var(--site-primary)]" aria-hidden /> {t('store.hero.kicker')}
          </span>
          <h1 className="kv-display mt-4 text-[2.15rem] font-extrabold leading-[1.02] text-[var(--site-ink)] [text-wrap:balance] sm:mt-5 sm:text-5xl md:text-[2.9rem] lg:text-[3.6rem] xl:text-[4.25rem]">
            {t('store.hero.title')}
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-[var(--site-muted)] sm:mt-5 sm:text-lg sm:leading-8">{t('store.hero.text')}</p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:flex sm:flex-wrap sm:gap-4">
            <Link href={href('/products')} className="kv-btn kv-btn-red">
              {t('store.hero.cta')} <ArrowRightIcon className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
            <Link href={href(categoryHref('stirling-engines'))} className="kv-btn kv-btn-white">
              {t('store.hero.cta2')}
            </Link>
          </div>

          <dl className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t-2 border-dashed border-[var(--site-ink)]/15 pt-5 sm:mt-8 sm:gap-x-7">
            {stats.map(({ icon: Icon, value, label }) => (
              <div key={label} className="flex items-center gap-2">
                <dt className="sr-only">{label}</dt>
                <Icon className="h-5 w-5 shrink-0 text-[var(--site-primary)]" aria-hidden />
                <dd className="text-sm font-semibold text-[var(--site-muted)]">
                  {value ? <span className="kv-display mr-1 text-lg font-extrabold text-[var(--site-ink)]">{value}</span> : null}
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {picks.length > 0 ? (
          <HeroSpotlight
            picks={picks}
            labels={{
              kicker: t('store.hero.spotlight'),
              view: t('store.hero.view'),
              prev: t('store.hero.prev'),
              next: t('store.hero.next'),
              show: t('store.hero.show'),
            }}
          />
        ) : null}
      </div>
    </section>
  );
}
