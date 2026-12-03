'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getErrorMessage } from '@/lib/errors';
import { MerchandisingService, type Promotion, type PromotionPreview, type PromotionScope } from '@/services/merchandising.service';
import SortableProductList from './SortableProductList';
import { fromLocalInput, money, toLocalInput, useCategoryTree } from './merch-utils';
import { Toggle, inputCls, labelCls } from './ui';

export default function PromotionEditor({ initial, onClose, onSaved }: { initial: Promotion; onClose: () => void; onSaved: (p: Promotion) => void }) {
  const { t } = useAdminI18n();
  const { ordered } = useCategoryTree();
  const [p, setP] = useState<Promotion>(initial);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<PromotionPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [brandFilter, setBrandFilter] = useState('');
  const { data: brands } = useQuery({ queryKey: ['admin', 'merch', 'brands'], queryFn: () => MerchandisingService.brands(), staleTime: 300_000 });

  const set = (patch: Partial<Promotion>) => {
    setP((prev) => ({ ...prev, ...patch }));
    setPreview(null);
  };
  const setTargets = (patch: Partial<Promotion['targets']>) => set({ targets: { ...p.targets, ...patch } });

  const runPreview = async () => {
    setPreviewing(true);
    try {
      setPreview(await MerchandisingService.previewPromotion(p));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Preview failed'));
    } finally {
      setPreviewing(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = p.id ? await MerchandisingService.updatePromotion(p.id, p) : await MerchandisingService.createPromotion(p);
      toast.success(t('merch.promo.saved', { en: 'Promotion saved', zh: '促销活动已保存' }));
      onSaved(saved);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Save failed'));
    } finally {
      setSaving(false);
    }
  };

  const filteredBrands = useMemo(
    () => (brands || []).filter((b) => !brandFilter || b.brand.toLowerCase().includes(brandFilter.toLowerCase())),
    [brands, brandFilter],
  );

  const scopes: Array<{ key: PromotionScope; label: string }> = [
    { key: 'products', label: t('merch.scope.products', { en: 'Specific products', zh: '指定商品' }) },
    { key: 'categories', label: t('merch.scope.categories', { en: 'Categories', zh: '按分类' }) },
    { key: 'brands', label: t('merch.scope.brands', { en: 'Brands', zh: '按品牌' }) },
    { key: 'all', label: t('merch.scope.all', { en: 'Whole store', zh: '全站' }) },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/30" onClick={onClose}>
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-900">
            {p.id ? t('merch.promo.edit', { en: 'Edit promotion', zh: '编辑促销活动' }) : t('merch.promo.new', { en: 'New promotion', zh: '新建促销活动' })}
          </h2>
          <button type="button" onClick={onClose} className="text-sm text-gray-500 hover:text-gray-800">✕</button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelCls}>{t('merch.promo.internalName', { en: 'Name (internal)', zh: '活动名称（后台可见）' })} *</label>
              <input className={inputCls} value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Spring V8 sale" />
            </div>
            <div>
              <label className={labelCls}>{t('merch.promo.badge', { en: 'Badge on product (public, optional)', zh: '前台角标文字（可选）' })}</label>
              <input className={inputCls} maxLength={60} value={p.label} onChange={(e) => set({ label: e.target.value })} placeholder="Spring Sale" />
            </div>
            <div>
              <label className={labelCls}>{t('merch.promo.type', { en: 'Discount type', zh: '折扣方式' })}</label>
              <div className="flex gap-2">
                <select className={inputCls} value={p.discount_type} onChange={(e) => set({ discount_type: e.target.value as Promotion['discount_type'] })}>
                  <option value="percent">{t('merch.promo.percent', { en: 'Percentage off', zh: '按百分比' })}</option>
                  <option value="fixed">{t('merch.promo.fixed', { en: 'Fixed amount off (USD)', zh: '立减金额（美元）' })}</option>
                </select>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  max={p.discount_type === 'percent' ? 90 : undefined}
                  className={`${inputCls} w-32`}
                  value={p.discount_value}
                  onChange={(e) => set({ discount_value: Number(e.target.value) })}
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {p.discount_type === 'percent'
                  ? t('merch.promo.percentHint', { en: `$100.00 → ${money(100 * (1 - (p.discount_value || 0) / 100))}`, zh: `例：$100.00 → ${money(100 * (1 - (p.discount_value || 0) / 100))}` })
                  : t('merch.promo.fixedHint', { en: 'Products cheaper than the amount are skipped.', zh: '售价低于立减金额的商品不参与。' })}
              </p>
            </div>
            <div>
              <label className={labelCls}>{t('merch.promo.priority', { en: 'Priority (tie-breaker)', zh: '优先级（同价时生效）' })}</label>
              <input type="number" className={inputCls} value={p.priority} onChange={(e) => set({ priority: Number(e.target.value) })} />
            </div>
          </div>

          <div>
            <p className={labelCls}>{t('merch.promo.appliesTo', { en: 'Applies to', zh: '适用范围' })}</p>
            <div className="mb-3 flex flex-wrap gap-2">
              {scopes.map((s) => (
                <button key={s.key} type="button" onClick={() => set({ scope: s.key })} className={`rounded-full border px-3 py-1.5 text-sm ${p.scope === s.key ? 'border-blue-600 bg-blue-50 font-semibold text-blue-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
                  {s.label}
                </button>
              ))}
            </div>

            {p.scope === 'products' ? (
              <SortableProductList ids={p.targets.product_ids} onChange={(ids) => setTargets({ product_ids: ids })} max={2000} />
            ) : null}

            {p.scope === 'categories' ? (
              <div className="max-h-72 overflow-y-auto rounded-lg border p-2">
                {ordered.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50" style={{ paddingLeft: 8 + c.depth * 18 }}>
                    <input
                      type="checkbox"
                      checked={p.targets.category_ids.includes(c.id)}
                      onChange={(e) =>
                        setTargets({ category_ids: e.target.checked ? [...p.targets.category_ids, c.id] : p.targets.category_ids.filter((x) => x !== c.id) })
                      }
                    />
                    <span className={c.depth === 0 ? 'font-medium' : ''}>{c.name}</span>
                    <span className="text-xs text-gray-400">{c.total}</span>
                  </label>
                ))}
                <p className="px-2 pt-2 text-xs text-gray-400">{t('merch.promo.catHint', { en: 'A category includes all of its subcategories.', zh: '勾选父分类会自动包含其全部子分类。' })}</p>
              </div>
            ) : null}

            {p.scope === 'brands' ? (
              <div className="rounded-lg border p-2">
                <input className={`${inputCls} mb-2`} value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} placeholder={t('merch.promo.findBrand', { en: 'Find brand…', zh: '搜索品牌…' })} />
                <div className="grid max-h-64 grid-cols-2 gap-1 overflow-y-auto md:grid-cols-3">
                  {filteredBrands.map((b) => (
                    <label key={b.brand} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50">
                      <input
                        type="checkbox"
                        checked={p.targets.brands.some((x) => x.toLowerCase() === b.brand.toLowerCase())}
                        onChange={(e) =>
                          setTargets({ brands: e.target.checked ? [...p.targets.brands, b.brand] : p.targets.brands.filter((x) => x.toLowerCase() !== b.brand.toLowerCase()) })
                        }
                      />
                      <span className="truncate">{b.brand}</span>
                      <span className="text-xs text-gray-400">{b.count}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {p.scope === 'all' ? (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {t('merch.promo.allWarn', { en: 'Every priced product in the store will be discounted.', zh: '全站所有有价格的商品都会打折，请确认折扣力度。' })}
              </p>
            ) : null}

            {p.scope !== 'products' ? (
              <details className="mt-3 rounded-lg border px-3 py-2" open={p.targets.exclude_product_ids.length > 0}>
                <summary className="cursor-pointer text-sm font-medium text-gray-700">
                  {t('merch.promo.exclude', { en: 'Exclude products', zh: '排除部分商品' })} ({p.targets.exclude_product_ids.length})
                </summary>
                <div className="mt-2">
                  <SortableProductList ids={p.targets.exclude_product_ids} onChange={(ids) => setTargets({ exclude_product_ids: ids })} max={2000} />
                </div>
              </details>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelCls}>{t('merch.startsAt', { en: 'Starts (optional)', zh: '开始时间（可选）' })}</label>
              <input type="datetime-local" className={inputCls} value={toLocalInput(p.starts_at)} onChange={(e) => set({ starts_at: fromLocalInput(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>{t('merch.endsAt', { en: 'Ends (optional)', zh: '结束时间（可选）' })}</label>
              <input type="datetime-local" className={inputCls} value={toLocalInput(p.ends_at)} onChange={(e) => set({ ends_at: fromLocalInput(e.target.value) })} />
            </div>
            <Toggle checked={p.show_countdown} onChange={(v) => set({ show_countdown: v })} label={t('merch.promo.countdown', { en: 'Show countdown on product page (needs an end time)', zh: '商品页显示倒计时（需要设置结束时间）' })} />
            <Toggle checked={p.is_active} onChange={(v) => set({ is_active: v })} label={t('merch.enabled', { en: 'Enabled', zh: '启用' })} />
          </div>

          <div className="rounded-lg border bg-gray-50 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-800">{t('merch.promo.preview', { en: 'Preview affected products', zh: '预览受影响的商品' })}</p>
              <button type="button" onClick={runPreview} disabled={previewing} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50">
                {previewing ? '…' : t('merch.promo.runPreview', { en: 'Preview', zh: '预览' })}
              </button>
            </div>
            {preview ? (
              <div className="mt-3">
                <p className="text-sm text-gray-700">
                  {t('merch.promo.previewCount', { en: `${preview.product_count} active products will be discounted.`, zh: `将有 ${preview.product_count} 个在售商品打折。` })}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3">
                  {preview.samples.map((s) => (
                    <div key={s.id} className="flex items-center gap-2 rounded border bg-white p-2">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-gray-50">
                        {s.image ? <Image src={s.image} alt="" fill sizes="40px" className="object-contain" /> : null}
                      </div>
                      <div className="min-w-0 text-xs">
                        <p className="line-clamp-1 font-medium text-gray-900">{s.name}</p>
                        <p>
                          <b className="text-red-600">{money(s.discounted_price)}</b> <s className="text-gray-400">{money(s.price)}</s>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t px-6 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-4 py-2 text-sm">{t('common.cancel', 'Cancel')}</button>
          <button type="button" onClick={save} disabled={saving} className="rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
