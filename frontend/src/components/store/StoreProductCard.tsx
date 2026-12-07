'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PlusIcon, CheckIcon, StarIcon } from '@heroicons/react/24/solid';
import type { Product } from '@/types';
import { useCartStore } from '@/store/cart.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { cn, formatCurrency, getDefaultProductImageWithSku, hasProductPrice, productPathSegment } from '@/lib/utils';

function productImages(product: Product): string[] {
  const urls = Array.isArray(product.image_urls) ? product.image_urls : [];
  if (urls.length > 0) return urls;
  return (product.images || []).map((image) => image.url).filter(Boolean);
}

export default function StoreProductCard({
  product,
  priority = false,
  className,
}: {
  product: Product;
  priority?: boolean;
  className?: string;
}) {
  const { t, href } = usePublicI18n();
  const addItem = useCartStore((state) => state.addItem);
  const [added, setAdded] = useState(false);
  // The hover image is only mounted after a real mouse hover: touch devices
  // never hover, so they no longer download a second image per card.
  const [wantSecondary, setWantSecondary] = useState(false);
  const [secondaryReady, setSecondaryReady] = useState(false);

  const images = productImages(product);
  const primary = images[0] || getDefaultProductImageWithSku(product.sku);
  const secondary = images[1];
  const link = href(`/products/${productPathSegment(product)}`);
  const priced = hasProductPrice(product);
  const soldOut = Number(product.stock_quantity) <= 0;
  const onSale = priced && !!product.compare_price && product.compare_price > product.price;
  const percentOff = onSale ? Math.round(((Number(product.compare_price) - product.price) / Number(product.compare_price)) * 100) : 0;
  const promoLabel = product.promotion?.label?.trim();

  const handleAdd = () => {
    if (!priced || soldOut) return;
    addItem(product, 1);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <article
      onPointerEnter={(event) => { if (event.pointerType === 'mouse' && secondary) setWantSecondary(true); }}
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-[1.1rem] border-2 border-[var(--site-ink)]/80 bg-white shadow-[4px_4px_0_rgba(31,27,24,0.12)] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:shadow-[6px_6px_0_rgba(209,27,43,0.22)]',
        className,
      )}
    >
      <Link href={link} className="relative block aspect-square overflow-hidden border-b border-[var(--site-line)] bg-white">
        <Image
          src={primary}
          alt={product.name}
          fill
          sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw"
          priority={priority}
          className={cn('object-contain p-3 transition-all duration-500', secondaryReady ? 'group-hover:opacity-0' : 'group-hover:scale-105')}
        />
        {secondary && wantSecondary ? (
          <Image
            src={secondary}
            onLoad={() => setSecondaryReady(true)}
            alt=""
            aria-hidden
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw"
            className="scale-105 object-contain p-3 opacity-0 transition-all duration-500 group-hover:scale-100 group-hover:opacity-100"
          />
        ) : null}
        <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {product.is_featured ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--site-ink)]/80 bg-[var(--site-yellow)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
              <StarIcon className="h-3 w-3" aria-hidden /> {t('store.card.pick')}
            </span>
          ) : null}
          {onSale ? (
            <span className="rounded-full border border-[var(--site-ink)]/80 bg-[var(--site-primary)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
              {percentOff >= 1 ? `−${percentOff}%` : t('store.card.sale')}
            </span>
          ) : null}
          {onSale && promoLabel ? (
            <span className="max-w-[9rem] truncate rounded-full border border-[var(--site-ink)]/80 bg-[var(--site-ink)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
              {promoLabel}
            </span>
          ) : null}
        </div>
        {soldOut ? (
          <span className="absolute inset-x-0 bottom-0 bg-[#2b2521]/90 py-1.5 text-center text-xs font-bold uppercase tracking-wider text-white">
            {t('store.card.soldOut')}
          </span>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:gap-2 sm:p-3.5">
        {product.brand ? (
          <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.11em] text-[var(--site-primary)] sm:text-[11px]">{product.brand}</span>
        ) : null}
        <h3 className="line-clamp-2 min-h-[2.35rem] text-[0.84rem] font-semibold leading-snug text-[var(--site-ink)] sm:min-h-[2.6rem] sm:text-[0.92rem]">
          <Link href={link} className="hover:text-[var(--site-primary)]">{product.name}</Link>
        </h3>
        <div className="mt-auto flex flex-col gap-2 border-t border-[#f3ebde] pt-2 sm:flex-row sm:items-end sm:justify-between sm:gap-2 sm:border-t-0 sm:pt-1.5">
          <div className="min-w-0 w-full sm:w-auto">
            {priced ? (
              <div className="flex min-h-[2.2rem] flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 text-center sm:min-h-0 sm:flex-col sm:items-start sm:justify-end sm:gap-0 sm:text-left">
                <div
                  className={cn(
                    'kv-display whitespace-nowrap text-[1.08rem] font-extrabold leading-tight tracking-tight tabular-nums sm:text-[1.12rem] lg:text-[1.2rem]',
                    onSale ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]',
                  )}
                >
                  {formatCurrency(product.price)}
                </div>
                {onSale ? (
                  <div className="whitespace-nowrap text-[11px] font-semibold tabular-nums text-[var(--site-muted)]/85 line-through decoration-[var(--site-muted)]/70 sm:mt-0.5 sm:text-xs">
                    {formatCurrency(product.compare_price as number)}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex min-h-[2.2rem] items-center justify-center text-center sm:min-h-0 sm:justify-start sm:text-left">
                <Link href={link} className="text-xs font-bold text-[var(--site-primary)] sm:text-sm">{t('products.contactForQuote')}</Link>
              </div>
            )}
          </div>
          {priced && !soldOut ? (
            <button
              type="button"
              onClick={handleAdd}
              aria-label={`${t('store.card.add')}: ${product.name}`}
              title={t('store.card.add')}
              className={cn(
                'flex h-9 w-full shrink-0 items-center justify-center gap-1 rounded-full border-[1.5px] border-[var(--site-ink)]/85 px-3 text-xs font-extrabold shadow-[2px_2px_0_rgba(31,27,24,0.14)] transition-all active:translate-x-0.5 active:translate-y-0.5 active:shadow-none sm:h-10 sm:w-10 sm:border-2 sm:px-0',
                added ? 'bg-emerald-400 text-[var(--site-ink)]' : 'bg-[var(--site-primary)] text-white hover:bg-[var(--site-primary-strong)]',
              )}
            >
              {added ? <CheckIcon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" /> : <PlusIcon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />}
              <span className="sm:hidden">{added ? 'Added' : t('store.card.add')}</span>
            </button>
          ) : (
            <Link
              href={link}
              aria-label={`${t('store.card.view')}: ${product.name}`}
              className="kv-btn kv-btn-white kv-btn-sm h-9 w-full justify-center px-3 text-xs sm:h-auto sm:w-auto sm:shrink-0 sm:px-3.5"
            >
              {t('store.card.view')}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
