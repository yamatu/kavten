'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, Bars3Icon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useAdminI18n } from '@/lib/admin-i18n';
import { MerchandisingService, type MerchCard } from '@/services/merchandising.service';
import ProductPicker from './ProductPicker';
import { money } from './merch-utils';

/** Ordered product list with drag & drop, arrows, remove and an add picker. */
export default function SortableProductList({
  ids,
  onChange,
  max,
  emptyText,
  hint,
  warnInactive = true,
}: {
  ids: number[];
  onChange: (ids: number[]) => void;
  max?: number;
  emptyText?: string;
  hint?: string;
  warnInactive?: boolean;
}) {
  const { t } = useAdminI18n();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [cache, setCache] = useState<Record<number, MerchCard>>({});

  const missing = ids.filter((id) => !cache[id]);
  const { isFetching } = useQuery({
    queryKey: ['admin', 'merch', 'lookup', missing.join(',')],
    queryFn: async () => {
      const cards = await MerchandisingService.lookup(missing);
      setCache((prev) => ({ ...prev, ...Object.fromEntries(cards.map((c) => [c.id, c])) }));
      return cards;
    },
    enabled: missing.length > 0,
  });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= ids.length || from === to) return;
    const next = [...ids];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const full = max !== undefined && ids.length >= max;

  return (
    <div>
      {hint ? <p className="mb-2 text-xs text-gray-500">{hint}</p> : null}
      {ids.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500">
          {emptyText || t('merch.list.empty', { en: 'No products yet.', zh: '还没有商品。' })}
        </div>
      ) : (
        <ol className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {ids.map((id, index) => {
            const card = cache[id];
            return (
              <li
                key={id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) move(dragIndex, index);
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`flex items-center gap-3 px-3 py-2 ${dragIndex === index ? 'bg-blue-50' : ''}`}
              >
                <Bars3Icon className="h-4 w-4 shrink-0 cursor-grab text-gray-400" aria-hidden />
                <span className="w-6 shrink-0 text-center text-xs font-semibold text-gray-400">{index + 1}</span>
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded border bg-gray-50">
                  {card?.image ? <Image src={card.image} alt="" fill sizes="44px" className="object-contain" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  {card ? (
                    <>
                      <Link href={`/admin/products/${id}/edit`} className="line-clamp-1 text-sm font-medium text-gray-900 hover:text-blue-700">{card.name}</Link>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                        <span>{card.sku}</span>
                        <span>
                          {card.effective_price < card.price ? (
                            <><b className="text-red-600">{money(card.effective_price)}</b> <s>{money(card.price)}</s></>
                          ) : money(card.price)}
                        </span>
                        {warnInactive && !card.is_active ? <span className="rounded bg-amber-100 px-1.5 text-amber-800">{t('merch.inactive', { en: 'inactive – hidden', zh: '已下架，前台不显示' })}</span> : null}
                        {card.price <= 0 ? <span className="rounded bg-amber-100 px-1.5 text-amber-800">{t('merch.noPrice', { en: 'no price', zh: '无价格' })}</span> : null}
                      </div>
                    </>
                  ) : (
                    <span className="text-sm text-gray-400">{isFetching ? '…' : `#${id} ${t('merch.missing', { en: '(deleted)', zh: '（已删除）' })}`}</span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Move up">
                    <ArrowUpIcon className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => move(index, index + 1)} disabled={index === ids.length - 1} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Move down">
                    <ArrowDownIcon className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => onChange(ids.filter((x) => x !== id))} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove">
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          disabled={full}
          onClick={() => setPickerOpen(true)}
          className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <PlusIcon className="h-4 w-4" /> {t('merch.list.add', { en: 'Add products', zh: '添加商品' })}
        </button>
        {max !== undefined ? <span className="text-xs text-gray-500">{ids.length} / {max}</span> : null}
      </div>
      <ProductPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        excludeIds={ids}
        max={max !== undefined ? Math.max(0, max - ids.length) : undefined}
        onPick={(picked, cards) => {
          setCache((prev) => ({ ...prev, ...Object.fromEntries(cards.map((c) => [c.id, c])) }));
          onChange([...ids, ...picked]);
        }}
      />
    </div>
  );
}
