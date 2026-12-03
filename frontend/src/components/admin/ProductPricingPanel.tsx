'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { StarIcon as StarOutline, TagIcon } from '@heroicons/react/24/outline';
import { StarIcon as StarSolid } from '@heroicons/react/24/solid';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getErrorMessage } from '@/lib/errors';
import { MerchandisingService, emptyPromotion, type Promotion } from '@/services/merchandising.service';
import PromotionEditor from '@/components/admin/merch/PromotionEditor';
import { formatDateTime, money } from '@/components/admin/merch/merch-utils';

const STATUS_STYLE: Record<string, string> = {
  live: 'bg-emerald-100 text-emerald-800',
  scheduled: 'bg-blue-100 text-blue-800',
  ended: 'bg-gray-100 text-gray-600',
  disabled: 'bg-gray-100 text-gray-500',
};

/** Product edit page: which discounts apply, the price customers pay, and homepage status. */
export default function ProductPricingPanel({
  productId,
  sku,
  isFeatured,
  onFeaturedChange,
}: {
  productId: number;
  sku?: string;
  isFeatured?: boolean;
  /** Keeps the main form's "featured" checkbox in step, so saving the form does not undo the toggle. */
  onFeaturedChange?: (value: boolean) => void;
}) {
  const { t, locale } = useAdminI18n();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [busy, setBusy] = useState(false);
  const fan = !!isFeatured;

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['admin', 'merch', 'pricing', productId],
    queryFn: () => MerchandisingService.productPricing(productId),
    enabled: productId > 0,
  });
  const { data: promotions } = useQuery({ queryKey: ['admin', 'merch', 'promotions'], queryFn: () => MerchandisingService.listPromotions() });

  const refresh = () => {
    void refetch();
    queryClient.invalidateQueries({ queryKey: ['admin', 'merch', 'promotions'] });
  };

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed'));
    } finally {
      setBusy(false);
    }
  };

  const openProductDiscount = () => {
    // Reuse this product's own single-product promotion when it already has one.
    const own = (promotions || []).find((p) => p.scope === 'products' && p.targets.product_ids.length === 1 && p.targets.product_ids[0] === productId);
    if (own) {
      setEditing(own);
      return;
    }
    const draft = emptyPromotion();
    draft.name = `Discount – ${sku || `#${productId}`}`;
    draft.scope = 'products';
    draft.targets.product_ids = [productId];
    setEditing(draft);
  };

  const discounted = data && data.effective_price < data.price;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
            <TagIcon className="h-5 w-5 text-red-500" /> {t('pricing.title', { en: 'Discounts & homepage', zh: '折扣与首页展示' })}
          </h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {t('pricing.desc', { en: 'The price customers pay right now, and every promotion that targets this product.', zh: '顾客当前实际支付的价格，以及所有覆盖本商品的促销活动。' })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              act(async () => {
                await MerchandisingService.boardAction(fan ? 'fan_remove' : 'fan_add', [productId]);
                onFeaturedChange?.(!fan);
              }, fan ? t('board.fanRemoved', { en: 'Removed from fan favourites', zh: '已移出粉丝最爱' }) : t('board.fanAdded', { en: 'Added to fan favourites', zh: '已加入粉丝最爱' }))
            }
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            {fan ? <StarSolid className="h-4 w-4 text-amber-400" /> : <StarOutline className="h-4 w-4" />}
            {fan ? t('pricing.isFan', { en: 'Fan favourite', zh: '粉丝最爱中' }) : t('board.fanAdd', { en: 'Add to fan favourites', zh: '设为粉丝最爱' })}
          </button>
          <button type="button" onClick={openProductDiscount} className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700">
            {t('pricing.setDiscount', { en: 'Set a discount for this product', zh: '给这个商品设置折扣' })}
          </button>
        </div>
      </div>

      {isLoading || !data ? (
        <p className="text-sm text-gray-500">{t('common.loading', 'Loading…')}</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-md bg-gray-50 px-4 py-3">
            <span className="text-sm text-gray-600">{t('pricing.list', { en: 'List price', zh: '原售价' })}: <b className="text-gray-900">{money(data.price)}</b></span>
            <span className="text-sm text-gray-600">
              {t('pricing.now', { en: 'Customers pay now', zh: '顾客当前支付' })}:{' '}
              <b className={discounted ? 'text-lg text-red-600' : 'text-gray-900'}>{money(data.effective_price)}</b>
              {discounted && data.promotion ? <span className="ml-1 text-xs text-red-600">(−{data.promotion.percent_off}%)</span> : null}
            </span>
            {data.compare_price && data.compare_price > data.price ? (
              <span className="text-sm text-gray-600">{t('pricing.compare', { en: 'Compare-at price', zh: '划线原价' })}: <s>{money(data.compare_price)}</s></span>
            ) : null}
          </div>

          {data.matches.length === 0 ? (
            <p className="text-sm text-gray-500">{t('pricing.none', { en: 'No promotion targets this product.', zh: '目前没有促销活动覆盖这个商品。' })}</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {data.matches.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[m.status]}`}>{m.status}</span>
                  <span className="font-medium text-gray-900">{m.name}</span>
                  <span className="font-semibold text-red-600">{m.discount_type === 'percent' ? `−${m.discount_value}%` : `−${money(m.discount_value)}`}</span>
                  <span className="text-gray-500">→ {money(m.price)}</span>
                  <span className="text-xs text-gray-400">
                    {m.starts_at ? formatDateTime(m.starts_at, locale) : ''}{m.ends_at ? ` → ${formatDateTime(m.ends_at, locale)}` : ''}
                  </span>
                  <span className="ml-auto flex gap-3 text-xs">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const full = (promotions || []).find((p) => p.id === m.id);
                        if (full) setEditing(full);
                      }}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      {t('common.edit', 'Edit')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(() => MerchandisingService.boardAction('promotion_remove', [productId], { promotion_id: m.id }), t('board.promoRemoved', { en: 'Removed from promotion', zh: '已移出促销' }))}
                      className="text-red-600 hover:text-red-800"
                    >
                      {m.scope === 'products' ? t('pricing.remove', { en: 'Remove product', zh: '移出活动' }) : t('pricing.exclude', { en: 'Exclude product', zh: '排除本商品' })}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {data.variants.length > 1 && discounted ? (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-gray-600">{t('pricing.variants', { en: 'Configuration prices after discount', zh: '各配置折后价' })}</summary>
              <ul className="mt-2 grid gap-1 md:grid-cols-2">
                {data.variants.map((v) => (
                  <li key={v.id} className={`flex justify-between rounded bg-gray-50 px-2 py-1 ${v.is_active ? '' : 'opacity-50'}`}>
                    <span className="truncate">{v.name}</span>
                    <span><b className="text-red-600">{money(v.effective_price)}</b> <s className="text-gray-400">{money(v.price)}</s></span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <p className="mt-3 text-xs text-gray-400">
            {t('pricing.more', { en: 'Site-wide, category and brand promotions are managed in ', zh: '全站、分类、品牌类活动在' })}
            <Link href="/admin/marketing" className="text-blue-600 hover:underline">{t('nav.marketing', { en: 'Marketing Center', zh: '营销中心' })}</Link>
            {t('pricing.more2', { en: '.', zh: '里统一管理。' })}
          </p>
        </>
      )}

      {editing ? (
        <PromotionEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
