'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { ArrowDownIcon, ArrowPathIcon, ArrowUpIcon, DocumentDuplicateIcon, PlusIcon, SparklesIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiClient } from '@/lib/api';
import { useAdminI18n } from '@/lib/admin-i18n';
import type { APIResponse, ProductVariant, ProductVariantOption } from '@/types';

interface Row {
  id?: number;
  name: string;
  options: ProductVariantOption[];
  price: string;
  compare_price: string;
  sku_suffix: string;
  is_default: boolean;
  is_active: boolean;
}

export interface VariantSummary {
  count: number;
  activeCount: number;
  defaultPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
}

function toRow(v: ProductVariant): Row {
  let options: ProductVariantOption[] = [];
  try {
    options = JSON.parse(v.options || '[]');
  } catch {
    options = [];
  }
  return {
    id: v.id,
    name: v.name,
    options: options.length ? options : [{ name: 'Option', value: v.name }],
    price: String(v.price ?? ''),
    compare_price: v.compare_price ? String(v.compare_price) : '',
    sku_suffix: v.sku_suffix || '',
    is_default: v.is_default,
    is_active: v.is_active,
  };
}

function summarize(list: ProductVariant[]): VariantSummary {
  const active = list.filter((v) => v.is_active);
  const prices = active.map((v) => Number(v.price)).filter((p) => p > 0);
  const def = active.find((v) => v.is_default) || null;
  return {
    count: list.length,
    activeCount: active.length,
    defaultPrice: def ? Number(def.price) : prices.length ? Math.min(...prices) : null,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
  };
}

const rowName = (r: Row) => r.name || r.options.map((o) => o.value).filter(Boolean).join(' / ');
const money = (n: number) => `$${n.toFixed(2)}`;

export default function ProductVariantsEditor({
  productId,
  basePrice,
  onSummary,
}: {
  productId: number;
  basePrice?: number;
  onSummary?: (s: VariantSummary) => void;
}) {
  const { locale } = useAdminI18n();
  const L = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const [rows, setRows] = useState<Row[]>([]);
  const [savedJSON, setSavedJSON] = useState('[]');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [axesText, setAxesText] = useState('');
  const [bulkMode, setBulkMode] = useState<'set' | 'add' | 'percent'>('add');
  const [bulkValue, setBulkValue] = useState('');

  const dirty = loaded && JSON.stringify(rows) !== savedJSON;

  const applyServer = useCallback(
    (list: ProductVariant[]) => {
      const next = list.map(toRow);
      setRows(next);
      setSavedJSON(JSON.stringify(next));
      onSummary?.(summarize(list));
    },
    [onSummary]
  );

  const load = useCallback(async () => {
    const res = await apiClient.get<APIResponse<ProductVariant[]>>(`/admin/products/${productId}/variants`);
    applyServer(res.data.data || []);
    setLoaded(true);
  }, [productId, applyServer]);

  useEffect(() => {
    void load();
  }, [load]);

  // Warn before leaving the page with unsaved configuration edits.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const axisNames = useMemo(() => Array.from(new Set(rows.flatMap((r) => r.options.map((o) => o.name)))), [rows]);

  const preview = useMemo(() => {
    const prices = rows.filter((r) => r.is_active).map((r) => Number(r.price)).filter((p) => p > 0);
    const def = rows.find((r) => r.is_default && r.is_active) || rows.find((r) => r.is_active);
    return {
      min: prices.length ? Math.min(...prices) : null,
      max: prices.length ? Math.max(...prices) : null,
      def: def && Number(def.price) > 0 ? Number(def.price) : null,
      active: rows.filter((r) => r.is_active).length,
    };
  }, [rows]);

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setOption = (i: number, axis: string, value: string) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const has = r.options.some((o) => o.name === axis);
        const options = has ? r.options.map((o) => (o.name === axis ? { ...o, value } : o)) : [...r.options, { name: axis, value }];
        return { ...r, options, name: options.map((o) => o.value).filter(Boolean).join(' / ') };
      })
    );
  const renameAxis = (from: string, to: string) => {
    const name = to.trim();
    if (!name || name === from) return;
    setRows((rs) => rs.map((r) => ({ ...r, options: r.options.map((o) => (o.name === from ? { ...o, name } : o)) })));
  };
  const move = (i: number, d: number) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const blankRow = (isFirst: boolean): Row => ({
    name: '',
    options: (axisNames.length ? axisNames : ['Option']).map((n) => ({ name: n, value: '' })),
    price: String(preview.def ?? basePrice ?? ''),
    compare_price: '',
    sku_suffix: '',
    is_default: isFirst,
    is_active: true,
  });
  const addRow = () => setRows((rs) => [...rs, blankRow(rs.length === 0)]);
  const duplicateRow = (i: number) =>
    setRows((rs) => {
      const src = rs[i];
      const copy: Row = { ...src, id: undefined, is_default: false, options: src.options.map((o) => ({ ...o })), name: `${rowName(src)} (copy)` };
      if (copy.options.length) copy.options[copy.options.length - 1].value += ' (copy)';
      const next = [...rs];
      next.splice(i + 1, 0, copy);
      return next;
    });
  const removeRow = (i: number) => {
    const r = rows[i];
    if (r.id && !window.confirm(L(`删除配置「${rowName(r)}」？保存后生效。`, `Delete "${rowName(r)}"? Takes effect when you save.`))) return;
    setRows((rs) => {
      const next = rs.filter((_, j) => j !== i);
      if (r.is_default && next.length) next[0] = { ...next[0], is_default: true };
      return next;
    });
  };

  const applyBulk = () => {
    const n = Number(bulkValue);
    if (!Number.isFinite(n) || bulkValue.trim() === '') {
      toast.error(L('请输入数值', 'Enter a number'));
      return;
    }
    setRows((rs) =>
      rs.map((r) => {
        const p = Number(r.price) || 0;
        let next = p;
        if (bulkMode === 'set') next = n;
        if (bulkMode === 'add') next = p + n;
        if (bulkMode === 'percent') next = p * (1 + n / 100);
        return { ...r, price: next > 0 ? next.toFixed(2) : r.price };
      })
    );
    toast.success(L('已批量调整，检查后点“保存配置”', 'Adjusted — review, then save'));
  };

  // "Color: Red, Blue\nBattery: 1 Battery, 2 Batteries" -> every combination
  const generate = () => {
    const axes = axesText
      .split('\n')
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx < 0) return null;
        const name = line.slice(0, idx).trim();
        const values = line
          .slice(idx + 1)
          .split(/[,，|]/)
          .map((v) => v.trim())
          .filter(Boolean);
        return name && values.length ? { name, values } : null;
      })
      .filter(Boolean) as Array<{ name: string; values: string[] }>;
    if (!axes.length) {
      toast.error(L('格式：每行一个维度，例如 “Color: Red, Blue”', 'One axis per line, e.g. "Color: Red, Blue"'));
      return;
    }
    let combos: ProductVariantOption[][] = [[]];
    for (const ax of axes) combos = combos.flatMap((c) => ax.values.map((v) => [...c, { name: ax.name, value: v }]));
    if (combos.length > 200) {
      toast.error(L('组合超过 200 个', 'More than 200 combinations'));
      return;
    }
    if (rows.length && !window.confirm(L(`将用 ${combos.length} 个组合替换当前列表（同名配置保留价格），继续？`, `Replace the list with ${combos.length} combinations (matching rows keep prices)?`))) return;
    const existing = new Map(rows.map((r) => [rowName(r).toLowerCase(), r]));
    const fallback = String(preview.def ?? basePrice ?? '');
    setRows(
      combos.map((opts, i) => {
        const name = opts.map((o) => o.value).join(' / ');
        const prev = existing.get(name.toLowerCase());
        return prev
          ? { ...prev, options: opts }
          : { name, options: opts, price: fallback, compare_price: '', sku_suffix: '', is_default: i === 0, is_active: true };
      })
    );
    toast.success(L(`已生成 ${combos.length} 个组合，请检查价格后保存`, `${combos.length} combinations generated — check prices, then save`));
  };

  const save = async () => {
    const names = new Set<string>();
    for (const r of rows) {
      const n = rowName(r).trim();
      if (!n) {
        toast.error(L('有配置没有填写选项值', 'A configuration has no option value'));
        return;
      }
      if (names.has(n.toLowerCase())) {
        toast.error(L(`配置重复：${n}`, `Duplicate configuration: ${n}`));
        return;
      }
      names.add(n.toLowerCase());
      if (!(Number(r.price) > 0)) {
        toast.error(L(`“${n}” 价格无效`, `Invalid price for "${n}"`));
        return;
      }
      if (r.compare_price && Number(r.compare_price) <= Number(r.price)) {
        toast.error(L(`“${n}” 的划线价必须高于售价，或留空`, `Compare price for "${n}" must be higher than the price, or empty`));
        return;
      }
    }
    if (rows.length > 0 && preview.active === 0) {
      toast.error(L('至少要启用一个配置', 'Enable at least one configuration'));
      return;
    }
    if (rows.length === 0 && savedJSON !== '[]' && !window.confirm(L('将删除全部配置，商品改为按主表单基础价格销售。继续？', 'Remove all configurations? The product will sell at its base price.'))) return;
    setSaving(true);
    try {
      const res = await apiClient.put<APIResponse<ProductVariant[]>>(`/admin/products/${productId}/variants`, {
        variants: rows.map((r) => ({
          id: r.id,
          name: rowName(r),
          options: r.options.filter((o) => o.name.trim() && o.value.trim()),
          price: Number(r.price),
          compare_price: r.compare_price ? Number(r.compare_price) : null,
          sku_suffix: r.sku_suffix,
          is_default: r.is_default,
          is_active: r.is_active,
        })),
      });
      const list = res.data.data || [];
      applyServer(list);
      const s = summarize(list);
      toast.success(
        list.length
          ? L(`已保存 ${list.length} 个配置，基础价格已同步为 ${money(s.defaultPrice || 0)}`, `Saved ${list.length} configurations; base price synced to ${money(s.defaultPrice || 0)}`)
          : L('已清空配置，商品按基础价格销售', 'Configurations removed')
      );
    } catch {
      // toast via API layer
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="product-configurations" className="scroll-mt-20 rounded-lg bg-white shadow">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
        <div>
          <h2 className="text-lg font-medium text-gray-900">
            {L('选装配置 / 价格', 'Configurations / Pricing')}
            {dirty && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">{L('未保存', 'Unsaved')}</span>}
          </h2>
          <p className="text-sm text-gray-500">
            {L(
              '客户在商品页选择配置，下单按所选配置价格结算（服务端校验）。有配置时，商品基础价格自动等于“默认”配置的价格，主表单里的价格不可单独修改。',
              'Shoppers pick a configuration; checkout charges its price (verified server-side). With configurations, the base price always equals the default configuration.'
            )}
          </p>
          {preview.min !== null && (
            <p className="mt-1 text-sm text-gray-700">
              {L('启用', 'Active')} {preview.active}/{rows.length} · {L('价格区间', 'Range')}{' '}
              <b>{preview.min === preview.max ? money(preview.min) : `${money(preview.min)} – ${money(preview.max || 0)}`}</b>
              {preview.def !== null && (
                <>
                  {' '}
                  · {L('默认', 'Default')} <b>{money(preview.def)}</b>
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addRow} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm">
            <PlusIcon className="h-4 w-4" />
            {L('添加配置', 'Add')}
          </button>
          {dirty && (
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm">
              <ArrowPathIcon className="h-4 w-4" />
              {L('撤销修改', 'Discard')}
            </button>
          )}
          <button
            type="button"
            disabled={saving || !loaded || !dirty}
            onClick={() => void save()}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
          >
            {saving ? L('保存中…', 'Saving…') : L('保存配置', 'Save configurations')}
          </button>
        </div>
      </div>

      <div className="grid gap-0 border-b md:grid-cols-2 md:divide-x">
        <details className="px-6 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-gray-700">
            <SparklesIcon className="mr-1 inline h-4 w-4" />
            {L('按维度批量生成组合', 'Generate combinations from option axes')}
          </summary>
          <textarea
            rows={3}
            value={axesText}
            onChange={(e) => setAxesText(e.target.value)}
            placeholder={'Color: Light Gray, Dark Gray, Desert Yellow\nBattery: With 1 Battery, With 2 Battery'}
            className="mt-2 w-full rounded-md border-gray-300 font-mono text-xs"
          />
          <button type="button" onClick={generate} className="mt-1 rounded bg-gray-800 px-3 py-1 text-xs text-white">
            {L('生成（同名配置保留价格）', 'Generate (keeps prices of matching rows)')}
          </button>
        </details>
        <details className="px-6 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-gray-700">{L('批量调价', 'Bulk price change')}</summary>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select value={bulkMode} onChange={(e) => setBulkMode(e.target.value as typeof bulkMode)} className="rounded-md border-gray-300 text-sm">
              <option value="add">{L('全部加/减金额 $', 'Add / subtract $')}</option>
              <option value="percent">{L('全部按百分比 %', 'Change by %')}</option>
              <option value="set">{L('全部设为 $', 'Set all to $')}</option>
            </select>
            <input
              type="number"
              step="0.01"
              value={bulkValue}
              onChange={(e) => setBulkValue(e.target.value)}
              placeholder={bulkMode === 'percent' ? '10 / -5' : '20 / -10'}
              className="w-28 rounded-md border-gray-300 text-sm"
            />
            <button type="button" onClick={applyBulk} disabled={!rows.length} className="rounded bg-gray-800 px-3 py-1.5 text-xs text-white disabled:opacity-40">
              {L('应用', 'Apply')}
            </button>
          </div>
        </details>
      </div>

      {rows.length === 0 ? (
        <p className="px-6 py-6 text-sm text-gray-500">
          {loaded ? L('该商品没有选装配置，按主表单的基础价格销售。点“添加配置”即可开始。', 'No configurations — sold at the base price.') : L('加载中…', 'Loading…')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2" />
                {axisNames.map((a) => (
                  <th key={a} className="px-3 py-2">
                    <input
                      defaultValue={a}
                      onBlur={(e) => renameAxis(a, e.target.value)}
                      title={L('点击可重命名维度', 'Click to rename this axis')}
                      className="w-36 border-0 border-b border-dashed border-gray-300 bg-transparent p-0 text-xs font-semibold uppercase text-gray-600 focus:ring-0"
                    />
                  </th>
                ))}
                <th className="px-3 py-2">{L('售价 $', 'Price $')}</th>
                <th className="px-3 py-2">{L('划线价 $', 'Compare $')}</th>
                <th className="px-3 py-2">{L('SKU 后缀', 'SKU suffix')}</th>
                <th className="px-3 py-2">{L('默认', 'Default')}</th>
                <th className="px-3 py-2">{L('启用', 'Active')}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r, i) => (
                <tr key={r.id ?? `new-${i}`} className={r.is_active ? '' : 'bg-gray-50 opacity-60'}>
                  <td className="whitespace-nowrap px-2">
                    <button type="button" onClick={() => move(i, -1)} aria-label="up" disabled={i === 0} className="disabled:opacity-30">
                      <ArrowUpIcon className="h-3.5 w-3.5 text-gray-400" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} aria-label="down" disabled={i === rows.length - 1} className="disabled:opacity-30">
                      <ArrowDownIcon className="h-3.5 w-3.5 text-gray-400" />
                    </button>
                  </td>
                  {axisNames.map((a) => (
                    <td key={a} className="px-3 py-1.5">
                      <input value={r.options.find((o) => o.name === a)?.value || ''} onChange={(e) => setOption(i, a, e.target.value)} className="w-40 rounded border-gray-300 text-sm" />
                    </td>
                  ))}
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={r.price}
                      onChange={(e) => update(i, { price: e.target.value })}
                      className={`w-24 rounded text-sm ${Number(r.price) > 0 ? 'border-gray-300' : 'border-red-400'}`}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={r.compare_price}
                      onChange={(e) => update(i, { compare_price: e.target.value })}
                      className={`w-24 rounded text-sm ${r.compare_price && Number(r.compare_price) <= Number(r.price) ? 'border-red-400' : 'border-gray-300'}`}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <input value={r.sku_suffix} onChange={(e) => update(i, { sku_suffix: e.target.value })} className="w-24 rounded border-gray-300 text-sm" />
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="radio"
                      name={`default-${productId}`}
                      checked={r.is_default}
                      onChange={() => setRows((rs) => rs.map((x, j) => ({ ...x, is_default: j === i, is_active: j === i ? true : x.is_active })))}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <input type="checkbox" checked={r.is_active} disabled={r.is_default} title={r.is_default ? L('默认配置必须启用', 'The default must stay active') : ''} onChange={(e) => update(i, { is_active: e.target.checked })} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <button type="button" onClick={() => duplicateRow(i)} aria-label="duplicate" title={L('复制一行', 'Duplicate')} className="mr-2">
                      <DocumentDuplicateIcon className="h-4 w-4 text-gray-500" />
                    </button>
                    <button type="button" onClick={() => removeRow(i)} aria-label="delete" title={L('删除', 'Delete')}>
                      <TrashIcon className="h-4 w-4 text-red-500" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-between border-t px-6 py-2 text-xs text-gray-500">
            <span>{L('提示：删除全部行再保存 = 取消选装配置。', 'Tip: delete every row and save to remove configurations.')}</span>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(L('清空列表？（保存后才生效）', 'Clear the list? (takes effect on save)'))) setRows([]);
              }}
              className="text-red-600 hover:underline"
            >
              {L('清空全部', 'Clear all')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
