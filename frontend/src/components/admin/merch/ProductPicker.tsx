'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { CheckIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useAdminI18n } from '@/lib/admin-i18n';
import { MerchandisingService, type MerchCard } from '@/services/merchandising.service';
import { money, useCategoryTree } from './merch-utils';

/** Modal product search with multi-select. */
export default function ProductPicker({
  open,
  onClose,
  onPick,
  excludeIds = [],
  max,
  title,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ids: number[], cards: MerchCard[]) => void;
  excludeIds?: number[];
  max?: number;
  title?: string;
}) {
  const { t } = useAdminI18n();
  const { ordered } = useCategoryTree();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Map<number, MerchCard>>(new Map());

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!open) {
      setPicked(new Map());
      setSearch('');
    }
  }, [open]);

  const { data, isFetching } = useQuery({
    queryKey: ['admin', 'merch', 'picker', debounced, categoryId, page],
    queryFn: () => MerchandisingService.board({ search: debounced || undefined, category_id: categoryId || undefined, status: 'active', page, page_size: 24, sort: debounced ? undefined : 'popular' }),
    enabled: open,
  });

  if (!open) return null;
  const excluded = new Set(excludeIds);
  const full = max !== undefined && picked.size >= max;

  const toggle = (card: MerchCard) => {
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(card.id)) next.delete(card.id);
      else if (!full) next.set(card.id, card);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h3 className="text-base font-semibold text-gray-900">{title || t('merch.picker.title', { en: 'Choose products', zh: '选择商品' })}</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2 border-b px-5 py-3">
          <div className="relative min-w-[220px] flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('merch.picker.search', { en: 'Search name, SKU, brand…', zh: '搜索名称、SKU、品牌…' })}
              className="w-full rounded-md border border-gray-300 py-2 pl-8 pr-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} className="rounded-md border border-gray-300 px-2 py-2 text-sm">
            <option value="">{t('merch.allCategories', { en: 'All categories', zh: '全部分类' })}</option>
            {ordered.map((c) => (
              <option key={c.id} value={c.id}>{'\u00a0\u00a0'.repeat(c.depth)}{c.name} ({c.total})</option>
            ))}
          </select>
        </div>
        <div className="min-h-[240px] flex-1 overflow-y-auto p-4">
          {isFetching && !data ? <p className="py-10 text-center text-sm text-gray-500">{t('common.loading', 'Loading…')}</p> : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {(data?.data || []).map((card) => {
              const isExcluded = excluded.has(card.id);
              const isPicked = picked.has(card.id);
              return (
                <button
                  type="button"
                  key={card.id}
                  disabled={isExcluded || (full && !isPicked)}
                  onClick={() => toggle(card)}
                  className={`relative flex flex-col rounded-lg border p-2 text-left transition ${isPicked ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-400'} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  {isPicked ? <CheckIcon className="absolute right-2 top-2 h-5 w-5 rounded-full bg-blue-600 p-0.5 text-white" /> : null}
                  <div className="relative mb-2 aspect-square w-full overflow-hidden rounded bg-gray-50">
                    {card.image ? <Image src={card.image} alt="" fill sizes="160px" className="object-contain p-1" /> : null}
                  </div>
                  <span className="line-clamp-2 text-xs font-medium text-gray-900">{card.name}</span>
                  <span className="mt-1 text-xs text-gray-500">
                    {card.effective_price < card.price ? (
                      <><span className="font-semibold text-red-600">{money(card.effective_price)}</span> <s>{money(card.price)}</s></>
                    ) : money(card.price)}
                    {isExcluded ? ` · ${t('merch.picker.added', { en: 'already added', zh: '已添加' })}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
          {data && data.data.length === 0 ? <p className="py-10 text-center text-sm text-gray-500">{t('merch.noResults', { en: 'No products found', zh: '没有找到商品' })}</p> : null}
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-2 py-1 disabled:opacity-40">‹</button>
            <span>{page} / {Math.max(1, data?.total_pages || 1)}</span>
            <button type="button" disabled={!data || page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded border px-2 py-1 disabled:opacity-40">›</button>
            <span className="ml-2 text-gray-400">{data?.total ?? 0} {t('merch.items', { en: 'items', zh: '个商品' })}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">
              {t('merch.picker.selected', { en: 'Selected', zh: '已选' })}: {picked.size}{max !== undefined ? ` / ${max}` : ''}
            </span>
            <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">{t('common.cancel', 'Cancel')}</button>
            <button
              type="button"
              disabled={picked.size === 0}
              onClick={() => {
                onPick(Array.from(picked.keys()), Array.from(picked.values()));
                onClose();
              }}
              className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('merch.picker.add', { en: 'Add selected', zh: '添加所选' })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
