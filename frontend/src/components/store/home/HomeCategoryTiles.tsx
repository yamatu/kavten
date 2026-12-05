import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import type { Category } from '@/types';
import { STORE_CATEGORIES, categoryHref, categoryLabelKey } from '@/lib/store-catalog';
import CategoryIcon from '@/components/store/CategoryIcon';

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Category bento.
 *   phone:   2 columns, first tile spans the full width but only one row
 *            (title left, photo right) so it doesn't eat a whole screen
 *   tablet:  2 columns, first tile 2×2
 *   desktop: 4 columns, first tile 2×2, last two tiles 2 wide
 * Icon + arrow share the top row; the title gets the full tile width below
 * them, and the photo sits in the lower part of the tile instead of under the
 * text, so nothing gets squeezed when the window narrows.
 */
export default function HomeCategoryTiles({ t, href, tree }: { t: T; href: (p: string) => string; tree: Category[] }) {
  const bySlug = new Map(tree.map((node) => [node.slug, node]));
  return (
    <section className="bg-white/62 py-12 sm:py-16 lg:py-20">
      <div className="kv-container">
        <div className="mb-6 flex items-end justify-between gap-4 sm:mb-10">
          <div className="min-w-0">
            <h2 className="kv-display text-3xl font-extrabold text-[var(--site-ink)] sm:text-5xl">{t('store.cats.title')}</h2>
            <p className="mt-2 hidden max-w-xl text-[var(--site-muted)] sm:block">{t('store.cats.text')}</p>
          </div>
          <Link href={href('/products')} className="kv-btn kv-btn-yellow kv-btn-sm shrink-0 sm:px-5 sm:py-3 sm:text-[0.95rem]">{t('store.allProducts')} →</Link>
        </div>

        <div className="grid auto-rows-[12rem] grid-cols-2 gap-3 sm:auto-rows-[15rem] sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {STORE_CATEGORIES.map((category, index) => {
            const node = bySlug.get(category.slug);
            const big = index === 0;
            const wide = index >= 5;
            const imageBox = big
              ? 'bottom-0 right-0 top-0 w-[52%] sm:inset-x-6 sm:top-40 sm:w-auto'
              : wide
                ? 'bottom-0 right-0 h-[58%] w-[80%] sm:h-[62%] sm:w-[72%] lg:h-[85%] lg:w-[45%]'
                : 'bottom-0 right-0 h-[58%] w-[80%] sm:h-[62%] sm:w-[72%]';
            return (
              <Link
                key={category.slug}
                href={href(categoryHref(category.slug))}
                className={`group relative flex flex-col overflow-hidden rounded-[1.2rem] border-2 border-[var(--site-ink)]/80 p-4 shadow-[4px_4px_0_rgba(31,27,24,0.12)] transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:shadow-[6px_6px_0_var(--site-primary)] sm:rounded-[1.4rem] sm:p-5 ${big ? 'col-span-2 sm:row-span-2' : ''} ${wide ? 'lg:col-span-2' : ''}`}
                style={{ background: category.tone }}
              >
                <div className={`relative z-10 flex items-start justify-between gap-2 ${big ? 'max-sm:w-[52%] max-sm:flex-col' : ''}`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[var(--site-ink)]/80 bg-white text-[var(--site-primary)] sm:h-11 sm:w-11">
                    <CategoryIcon slug={category.slug} className="h-5 w-5 sm:h-6 sm:w-6" />
                  </span>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/80 bg-white transition-colors group-hover:border-[var(--site-primary)] group-hover:bg-[var(--site-primary)] group-hover:text-white sm:h-10 sm:w-10 ${big ? 'max-sm:hidden' : ''}`}>
                    <ArrowUpRightIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                </div>
                <div className={`relative z-10 mt-2.5 min-w-0 sm:mt-3 ${big ? 'max-sm:w-[52%]' : ''}`}>
                  <h3 className={`kv-display font-extrabold leading-[1.1] text-[var(--site-ink)] [overflow-wrap:anywhere] ${big ? 'text-2xl sm:text-4xl' : 'text-base sm:text-xl'}`}>
                    {t(categoryLabelKey(category.slug))}
                  </h3>
                  {node?.product_count ? (
                    <p className="mt-1 text-xs font-bold text-[var(--site-muted)]">{t('store.cats.items', { count: node.product_count })}</p>
                  ) : null}
                </div>
                {big && category.children.length > 0 ? (
                  <div className="relative z-10 mt-4 hidden flex-wrap gap-2 sm:flex">
                    {category.children.slice(0, 5).map((child) => (
                      <span key={child.slug} className="kv-chip">{t(categoryLabelKey(child.slug))}</span>
                    ))}
                  </div>
                ) : null}
                {node?.image_url ? (
                  <div className={`pointer-events-none absolute ${imageBox}`}>
                    <Image
                      src={node.image_url}
                      alt=""
                      fill
                      sizes={big ? '(min-width: 1024px) 45vw, (min-width: 640px) 90vw, 50vw' : '(min-width: 1024px) 20vw, 40vw'}
                      className="object-contain object-bottom mix-blend-multiply transition-transform duration-500 [mask-image:radial-gradient(ellipse_90%_90%_at_54%_56%,black_64%,transparent_98%)] group-hover:scale-105"
                    />
                  </div>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
