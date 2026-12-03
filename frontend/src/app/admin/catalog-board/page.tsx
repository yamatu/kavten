'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import {
  ArrowTopRightOnSquareIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EyeSlashIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  Squares2X2Icon,
  ListBulletIcon,
  StarIcon as StarOutline,
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolid } from '@heroicons/react/24/solid';
import AdminLayout from '@/components/admin/AdminLayout';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getErrorMessage } from '@/lib/errors';
import { ProductService } from '@/services';
import { MerchandisingService, type BoardAction, type MerchCard } from '@/services/merchandising.service';
import { money, useCategoryTree, type CategoryNode } from '@/components/admin/merch/merch-utils';
import { productPathSegment } from '@/lib/utils';
import { STORE_CATEGORIES } from '@/lib/store-catalog';

const PAGE_SIZES = [24, 48, 96];

function TreeItem({
  node,
  selected,
  onSelect,
  expanded,
  toggle,
}: {
  node: CategoryNode;
  selected: string;
  onSelect: (id: string) => void;
  expanded: Set<number>;
  toggle: (id: number) => void;
}) {
  const open = expanded.has(node.id);
  const active = selected === String(node.id);
  return (
    <li>
      <div className={`flex items-center rounded-md pr-2 text-sm ${active ? 'bg-blue-100 text-blue-800' : 'text-gray-700 hover:bg-gray-100'}`} style={{ paddingLeft: 4 + node.depth * 14 }}>
        {node.kids.length > 0 ? (
          <button type="button" onClick={() => toggle(node.id)} className="rounded p-0.5 text-gray-400 hover:text-gray-700" aria-label={open ? 'Collapse' : 'Expand'}>
            {open ? <ChevronDownIcon className="h-3.5 w-3.5" /> : <ChevronRightIcon className="h-3.5 w-3.5" />}
          </button>
        ) : (
          <span className="inline-block w-[18px]" />
        )}
        <button type="button" onClick={() => onSelect(String(node.id))} className={`flex flex-1 items-center justify-between gap-2 py-1.5 text-left ${node.is_active === false ? 'opacity-50' : ''}`}>
          <span className={`truncate ${node.depth === 0 ? 'font-medium' : ''}`}>{node.name}</span>
          <span className="shrink-0 text-xs text-gray-400">{node.total}</span>
        </button>
      </div>
      {open && node.kids.length > 0 ? (
        <ul>
          {node.kids.map((kid) => (
            <TreeItem key={kid.id} node={kid} selected={selected} onSelect={onSelect} expanded={expanded} toggle={toggle} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function CatalogBoardPage() {
  const { t } = useAdminI18n();
  const queryClient = useQueryClient();
  const { roots, ordered, byId } = useCategoryTree();

  const [categoryId, setCategoryId] = useState('');
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('category');
    if (fromUrl) setCategoryId(fromUrl);
  }, []);
  const [includeSub, setIncludeSub] = useState(true);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(48);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [moveTarget, setMoveTarget] = useState('');
  const [shelfTarget, setShelfTarget] = useState('');
  const [promoTarget, setPromoTarget] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected(new Set());
  }, [categoryId, includeSub, debounced, status, sort, page, pageSize]);

  const params = { category_id: categoryId || undefined, include_descendants: includeSub ? 'true' : 'false', search: debounced || undefined, status: status || undefined, sort, page, page_size: pageSize };
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'merch', 'board', params],
    queryFn: () => MerchandisingService.board(params),
    placeholderData: (prev) => prev,
  });
  const { data: promotions } = useQuery({ queryKey: ['admin', 'merch', 'promotions'], queryFn: () => MerchandisingService.listPromotions() });

  const cards = useMemo(() => data?.data ?? [], [data]);
  const ids = Array.from(selected);
  const allOnPage = cards.length > 0 && cards.every((c) => selected.has(c.id));
  const currentCategory = categoryId && categoryId !== 'uncategorized' ? byId.get(Number(categoryId)) : undefined;

  const refresh = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'merch', 'settings'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'merch', 'promotions'] });
  };

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      toast.success(label);
      await refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const boardAction = (action: BoardAction, target: number[], extra: { shelf_id?: string; promotion_id?: number } = {}, label?: string) =>
    run(label || t('board.done', { en: 'Updated', zh: '已更新' }), () => MerchandisingService.boardAction(action, target, extra));

  const bulk = (payload: Parameters<typeof ProductService.bulkUpdateProducts>[0], label: string, target = ids) =>
    run(label, () => ProductService.bulkUpdateProducts({ ...payload, ids: target }));

  const toggleFan = (card: MerchCard) =>
    boardAction(card.is_featured ? 'fan_remove' : 'fan_add', [card.id], {}, card.is_featured ? t('board.fanRemoved', { en: 'Removed from fan favourites', zh: '已移出粉丝最爱' }) : t('board.fanAdded', { en: 'Added to fan favourites', zh: '已加入粉丝最爱' }));

  const toggleSelect = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const shelfName = (key: string) => {
    const cat = STORE_CATEGORIES.find((c) => String(c.id) === key);
    return byId.get(Number(key))?.name || cat?.slug || key;
  };

  const statusFilters: Array<[string, string]> = [
    ['', t('board.f.all', { en: 'All', zh: '全部' })],
    ['active', t('board.f.active', { en: 'On sale (active)', zh: '已上架' })],
    ['inactive', t('board.f.inactive', { en: 'Inactive', zh: '已下架' })],
    ['featured', t('board.f.featured', { en: 'Fan favourites', zh: '粉丝最爱' })],
    ['on_sale', t('board.f.onSale', { en: 'Has compare price', zh: '有划线原价' })],
    ['no_price', t('board.f.noPrice', { en: 'No price', zh: '无价格' })],
    ['no_image', t('board.f.noImage', { en: 'No image', zh: '无图片' })],
  ];

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{t('nav.catalogBoard', { en: 'Category board', zh: '分类商品看板' })}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {t('board.subtitle', {
                en: 'Browse products by category, then publish, feature, pin, discount or move them in bulk.',
                zh: '按分类查看商品，批量上下架、设为粉丝最爱、首页置顶、加入促销或移动分类。',
              })}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/admin/categories" className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">{t('nav.categories', 'Categories')}</Link>
            <Link href="/admin/marketing" className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">{t('nav.marketing', { en: 'Marketing Center', zh: '营销中心' })}</Link>
            <Link href="/admin/products/new" className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700">{t('board.newProduct', { en: 'New product', zh: '新建商品' })}</Link>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          {/* Category tree */}
          <aside className="h-fit rounded-lg border border-gray-200 bg-white p-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <ul className="space-y-0.5">
              <li>
                <button type="button" onClick={() => setCategoryId('')} className={`flex w-full justify-between rounded-md px-2 py-1.5 text-sm ${categoryId === '' ? 'bg-blue-100 font-semibold text-blue-800' : 'text-gray-700 hover:bg-gray-100'}`}>
                  {t('board.allProducts', { en: 'All products', zh: '全部商品' })}
                </button>
              </li>
              {roots.map((node) => (
                <TreeItem
                  key={node.id}
                  node={node}
                  selected={categoryId}
                  onSelect={(id) => {
                    setCategoryId(id);
                    setPage(1);
                  }}
                  expanded={expanded}
                  toggle={(id) =>
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    })
                  }
                />
              ))}
              <li>
                <button type="button" onClick={() => setCategoryId('uncategorized')} className={`flex w-full justify-between rounded-md px-2 py-1.5 text-sm ${categoryId === 'uncategorized' ? 'bg-blue-100 font-semibold text-blue-800' : 'text-gray-500 hover:bg-gray-100'}`}>
                  {t('board.uncategorized', { en: 'Missing category', zh: '分类缺失' })}
                </button>
              </li>
            </ul>
          </aside>

          <div className="min-w-0 space-y-3">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-3">
              <div className="relative min-w-[220px] flex-1">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('merch.picker.search', { en: 'Search name, SKU, brand…', zh: '搜索名称、SKU、品牌…' })} className="w-full rounded-md border border-gray-300 py-2 pl-8 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
              </div>
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-md border border-gray-300 px-2 py-2 text-sm">
                <option value="newest">{t('board.sort.newest', { en: 'Newest', zh: '最新' })}</option>
                <option value="updated">{t('board.sort.updated', { en: 'Recently edited', zh: '最近编辑' })}</option>
                <option value="popular">{t('board.sort.popular', { en: 'Most viewed', zh: '浏览最多' })}</option>
                <option value="price_desc">{t('board.sort.priceDesc', { en: 'Price high → low', zh: '价格从高到低' })}</option>
                <option value="price_asc">{t('board.sort.priceAsc', { en: 'Price low → high', zh: '价格从低到高' })}</option>
                <option value="name">{t('board.sort.name', { en: 'Name A–Z', zh: '名称 A–Z' })}</option>
                <option value="oldest">{t('board.sort.oldest', { en: 'Oldest', zh: '最早' })}</option>
              </select>
              {currentCategory && currentCategory.kids.length > 0 ? (
                <label className="flex items-center gap-1.5 text-sm text-gray-700">
                  <input type="checkbox" checked={includeSub} onChange={(e) => setIncludeSub(e.target.checked)} /> {t('board.includeSub', { en: 'Include subcategories', zh: '包含子分类' })}
                </label>
              ) : null}
              <div className="ml-auto flex items-center gap-1">
                <button type="button" onClick={() => setView('grid')} className={`rounded p-1.5 ${view === 'grid' ? 'bg-gray-200' : 'hover:bg-gray-100'}`} aria-label="Grid"><Squares2X2Icon className="h-4 w-4" /></button>
                <button type="button" onClick={() => setView('list')} className={`rounded p-1.5 ${view === 'list' ? 'bg-gray-200' : 'hover:bg-gray-100'}`} aria-label="List"><ListBulletIcon className="h-4 w-4" /></button>
              </div>
              <div className="flex w-full flex-wrap gap-1.5">
                {statusFilters.map(([key, label]) => (
                  <button key={key} type="button" onClick={() => { setStatus(key); setPage(1); }} className={`rounded-full border px-3 py-1 text-xs ${status === key ? 'border-blue-600 bg-blue-50 font-semibold text-blue-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Heading */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-sm text-gray-600">
                <span className="font-semibold text-gray-900">{currentCategory?.path || (categoryId === 'uncategorized' ? t('board.uncategorized', { en: 'Missing category', zh: '分类缺失' }) : t('board.allProducts', { en: 'All products', zh: '全部商品' }))}</span>
                {' · '}{data?.total ?? 0} {t('merch.items', { en: 'items', zh: '个商品' })}
                {isFetching ? <span className="ml-2 text-gray-400">…</span> : null}
                {currentCategory ? (
                  <Link href={`/admin/categories?edit=${currentCategory.id}`} className="ml-3 text-blue-600 hover:underline">{t('board.editCategory', { en: 'Edit category', zh: '编辑分类' })}</Link>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input type="checkbox" checked={allOnPage} onChange={(e) => setSelected(e.target.checked ? new Set(cards.map((c) => c.id)) : new Set())} />
                {t('board.selectPage', { en: 'Select page', zh: '全选本页' })}
              </label>
            </div>

            {/* Bulk bar */}
            {ids.length > 0 ? (
              <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm shadow-sm">
                <span className="font-semibold text-blue-900">{t('board.selected', { en: `${ids.length} selected`, zh: `已选 ${ids.length} 个` })}</span>
                <button disabled={busy} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50" onClick={() => bulk({ is_active: true }, t('board.published', { en: 'Published', zh: '已上架' }))}>{t('board.publish', { en: 'Publish', zh: '上架' })}</button>
                <button disabled={busy} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50" onClick={() => bulk({ is_active: false }, t('board.unpublished', { en: 'Unpublished', zh: '已下架' }))}>{t('board.unpublish', { en: 'Unpublish', zh: '下架' })}</button>
                <button disabled={busy} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50" onClick={() => boardAction('fan_add', ids, {}, t('board.fanAdded', { en: 'Added to fan favourites', zh: '已加入粉丝最爱' }))}>★ {t('board.fanAdd', { en: 'Fan favourite', zh: '设为粉丝最爱' })}</button>
                <button disabled={busy} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50" onClick={() => boardAction('fan_remove', ids, {}, t('board.fanRemoved', { en: 'Removed from fan favourites', zh: '已移出粉丝最爱' }))}>☆ {t('board.fanRemove', { en: 'Remove favourite', zh: '取消粉丝最爱' })}</button>
                <button disabled={busy || ids.length > 3} type="button" title={ids.length > 3 ? 'Max 3' : ''} className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40" onClick={() => boardAction('hero_set', ids, {}, t('board.heroSet', { en: 'Homepage hero updated', zh: '首屏商品已更新' }))}>{t('board.hero', { en: 'Set as homepage hero', zh: '设为首屏展示' })}</button>

                <span className="mx-1 h-5 w-px bg-blue-200" />
                <select value={shelfTarget} onChange={(e) => setShelfTarget(e.target.value)} className="rounded border border-gray-300 bg-white px-2 py-1">
                  <option value="">{t('board.pinShelf', { en: 'Pin to homepage shelf…', zh: '置顶到首页货架…' })}</option>
                  {STORE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{shelfName(String(c.id))}</option>)}
                </select>
                <button disabled={busy || !shelfTarget} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40" onClick={() => boardAction('pin_add', ids, { shelf_id: shelfTarget }, t('board.pinned', { en: 'Pinned', zh: '已置顶' }))}>{t('board.pin', { en: 'Pin', zh: '置顶' })}</button>
                <button disabled={busy || !shelfTarget} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40" onClick={() => boardAction('pin_remove', ids, { shelf_id: shelfTarget }, t('board.unpinned', { en: 'Unpinned', zh: '已取消置顶' }))}>{t('board.unpin', { en: 'Unpin', zh: '取消置顶' })}</button>

                <span className="mx-1 h-5 w-px bg-blue-200" />
                <select value={promoTarget} onChange={(e) => setPromoTarget(e.target.value)} className="rounded border border-gray-300 bg-white px-2 py-1">
                  <option value="">{t('board.promo', { en: 'Promotion…', zh: '促销活动…' })}</option>
                  {(promotions || []).filter((p) => p.status !== 'ended').map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.discount_type === 'percent' ? `−${p.discount_value}%` : `−${money(p.discount_value)}`})</option>
                  ))}
                </select>
                <button disabled={busy || !promoTarget} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40" onClick={() => boardAction('promotion_add', ids, { promotion_id: Number(promoTarget) }, t('board.promoAdded', { en: 'Added to promotion', zh: '已加入促销' }))}>{t('board.join', { en: 'Add', zh: '加入' })}</button>
                <button disabled={busy || !promoTarget} type="button" className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40" onClick={() => boardAction('promotion_remove', ids, { promotion_id: Number(promoTarget) }, t('board.promoRemoved', { en: 'Removed from promotion', zh: '已移出促销' }))}>{t('board.leave', { en: 'Remove', zh: '移出' })}</button>

                <span className="mx-1 h-5 w-px bg-blue-200" />
                <select value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)} className="max-w-[220px] rounded border border-gray-300 bg-white px-2 py-1">
                  <option value="">{t('board.moveTo', { en: 'Move to category…', zh: '移动到分类…' })}</option>
                  {ordered.map((c) => <option key={c.id} value={c.id}>{'\u00a0\u00a0'.repeat(c.depth)}{c.name}</option>)}
                </select>
                <button
                  disabled={busy || !moveTarget}
                  type="button"
                  className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50 disabled:opacity-40"
                  onClick={() => {
                    const target = byId.get(Number(moveTarget));
                    if (!target) return;
                    if (!window.confirm(t('board.moveConfirm', { en: `Move ${ids.length} products to "${target.path}"?`, zh: `把 ${ids.length} 个商品移动到"${target.path}"？` }))) return;
                    void bulk({ target_category_id: target.id }, t('board.moved', { en: 'Moved', zh: '已移动' }));
                  }}
                >
                  {t('board.move', { en: 'Move', zh: '移动' })}
                </button>
                <button disabled={busy} type="button" className="ml-auto text-gray-500 hover:text-gray-800" onClick={() => setSelected(new Set())}>{t('board.clear', { en: 'Clear', zh: '取消选择' })}</button>
              </div>
            ) : null}

            {/* Products */}
            {cards.length === 0 && !isFetching ? (
              <div className="rounded-lg border border-dashed border-gray-300 bg-white py-14 text-center text-sm text-gray-500">{t('merch.noResults', { en: 'No products found', zh: '没有找到商品' })}</div>
            ) : view === 'grid' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {cards.map((card) => (
                  <BoardCard key={card.id} card={card} selected={selected.has(card.id)} onSelect={() => toggleSelect(card.id)} onFan={() => toggleFan(card)} onActive={() => bulk({ is_active: !card.is_active }, card.is_active ? t('board.unpublished', { en: 'Unpublished', zh: '已下架' }) : t('board.published', { en: 'Published', zh: '已上架' }), [card.id])} shelfName={shelfName} busy={busy} />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                <table className="min-w-full divide-y divide-gray-100 text-sm">
                  <tbody className="divide-y divide-gray-100">
                    {cards.map((card) => (
                      <tr key={card.id} className={selected.has(card.id) ? 'bg-blue-50' : 'hover:bg-gray-50'}>
                        <td className="w-8 px-3"><input type="checkbox" checked={selected.has(card.id)} onChange={() => toggleSelect(card.id)} /></td>
                        <td className="w-14 py-2">
                          <div className="relative h-12 w-12 overflow-hidden rounded border bg-gray-50">{card.image ? <Image src={card.image} alt="" fill sizes="48px" className="object-contain" /> : null}</div>
                        </td>
                        <td className="max-w-md px-3 py-2">
                          <Link href={`/admin/products/${card.id}/edit`} className="line-clamp-1 font-medium text-gray-900 hover:text-blue-700">{card.name}</Link>
                          <div className="text-xs text-gray-500">{card.sku} · {card.category_name}</div>
                          <Badges card={card} shelfName={shelfName} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right"><Price card={card} /></td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          <button type="button" disabled={busy} onClick={() => toggleFan(card)} className="mr-2 align-middle" aria-label="Fan favourite">
                            {card.is_featured ? <StarSolid className="h-5 w-5 text-amber-400" /> : <StarOutline className="h-5 w-5 text-gray-300 hover:text-amber-400" />}
                          </button>
                          <Link href={`/admin/products/${card.id}/edit`} className="align-middle text-blue-600"><PencilSquareIcon className="inline h-4 w-4" /></Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">‹</button>
                <span>{page} / {Math.max(1, data?.total_pages || 1)}</span>
                <button type="button" disabled={!data || page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">›</button>
              </div>
              <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="rounded border border-gray-300 bg-white px-2 py-1">
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / {t('board.page', { en: 'page', zh: '页' })}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function Price({ card }: { card: MerchCard }) {
  if (card.price <= 0) return <span className="text-xs font-semibold text-amber-700">Quote only</span>;
  const compare = card.effective_price < card.price ? card.price : card.compare_price && card.compare_price > card.price ? card.compare_price : null;
  return (
    <span>
      <b className={compare ? 'text-red-600' : 'text-gray-900'}>{money(card.effective_price)}</b>
      {compare ? <s className="ml-1 text-xs text-gray-400">{money(compare)}</s> : null}
    </span>
  );
}

function Badges({ card, shelfName }: { card: MerchCard; shelfName: (key: string) => string }) {
  const { t } = useAdminI18n();
  return (
    <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-semibold">
      {!card.is_active ? <span className="rounded bg-gray-200 px-1.5 py-0.5 text-gray-700">{t('board.b.inactive', { en: 'Inactive', zh: '已下架' })}</span> : null}
      {card.in_hero ? <span className="rounded bg-purple-100 px-1.5 py-0.5 text-purple-800">{t('board.b.hero', { en: 'Hero', zh: '首屏' })}</span> : null}
      {card.promotion_name ? <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700" title={card.promotion_name}>−{card.promotion?.percent_off}% {card.promotion_name}</span> : null}
      {card.pinned_shelves.map((k) => <span key={k} className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">{shelfName(k)}</span>)}
      {card.variant_count > 1 ? <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-600">{t('board.b.variants', { en: `${card.variant_count} options`, zh: `${card.variant_count} 个配置` })}</span> : null}
      {card.seo_noindex ? <span className="inline-flex items-center gap-0.5 rounded bg-gray-100 px-1.5 py-0.5 text-gray-600"><EyeSlashIcon className="h-3 w-3" /> noindex</span> : null}
      {card.stock_quantity <= 0 ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">{t('board.b.stock', { en: 'Out of stock', zh: '缺货' })}</span> : null}
    </div>
  );
}

function BoardCard({
  card,
  selected,
  onSelect,
  onFan,
  onActive,
  shelfName,
  busy,
}: {
  card: MerchCard;
  selected: boolean;
  onSelect: () => void;
  onFan: () => void;
  onActive: () => void;
  shelfName: (key: string) => string;
  busy: boolean;
}) {
  const { t } = useAdminI18n();
  return (
    <div className={`group relative flex flex-col rounded-lg border bg-white p-2 transition ${selected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-400'} ${card.is_active ? '' : 'opacity-70'}`}>
      <label className="absolute left-2 top-2 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-white/90 shadow-sm">
        <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`Select ${card.name}`} />
      </label>
      <button type="button" disabled={busy} onClick={onFan} className="absolute right-2 top-2 z-10 rounded-full bg-white/90 p-1 shadow-sm" title={card.is_featured ? t('board.fanRemove', { en: 'Remove favourite', zh: '取消粉丝最爱' }) : t('board.fanAdd', { en: 'Fan favourite', zh: '设为粉丝最爱' })}>
        {card.is_featured ? <StarSolid className="h-5 w-5 text-amber-400" /> : <StarOutline className="h-5 w-5 text-gray-400 hover:text-amber-400" />}
      </button>
      <button type="button" onClick={onSelect} className="relative mb-2 aspect-square w-full overflow-hidden rounded bg-gray-50">
        {card.image ? <Image src={card.image} alt="" fill sizes="220px" className="object-contain p-1" /> : <span className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">No image</span>}
      </button>
      <Link href={`/admin/products/${card.id}/edit`} className="line-clamp-2 min-h-[2.5rem] text-xs font-medium text-gray-900 hover:text-blue-700">{card.name}</Link>
      <div className="mt-1 flex items-center justify-between text-xs">
        <span className="truncate text-gray-400">{card.sku}</span>
        <Price card={card} />
      </div>
      <Badges card={card} shelfName={shelfName} />
      <div className="mt-2 flex items-center justify-between border-t pt-2 text-xs">
        <button type="button" disabled={busy} onClick={onActive} className={card.is_active ? 'text-gray-600 hover:text-gray-900' : 'font-semibold text-emerald-700 hover:text-emerald-900'}>
          {card.is_active ? t('board.unpublish', { en: 'Unpublish', zh: '下架' }) : t('board.publish', { en: 'Publish', zh: '上架' })}
        </button>
        <span className="flex items-center gap-2">
          <Link href={`/admin/products/${card.id}/edit`} className="text-blue-600 hover:text-blue-800">{t('common.edit', 'Edit')}</Link>
          {card.is_active ? (
            <a href={`/products/${productPathSegment(card)}`} target="_blank" rel="noreferrer" className="text-gray-400 hover:text-gray-700" aria-label="View on site"><ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" /></a>
          ) : null}
        </span>
      </div>
    </div>
  );
}
