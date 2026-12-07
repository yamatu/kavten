'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  XMarkIcon,
  LinkIcon,
} from '@heroicons/react/24/outline';
import {
  FinanceService,
  FinanceSampleItem,
  FinanceProductCostRow,
  formatCNY,
} from '@/services/finance.service';

interface Props {
  onRefresh: () => void;
}

const STATUS_OPTIONS = [
  { value: 'in_stock', label: '在库样品', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'filming', label: '拍摄/测试中', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'repairing', label: '寄修/返厂中', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  { value: 'sold', label: '已售出结转', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  { value: 'retired', label: '损耗/报废', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
];

export default function FinanceSamplesTab({ onRefresh }: Props) {
  const [rows, setRows] = useState<FinanceSampleItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceSampleItem | null>(null);
  const [batchName, setBatchName] = useState('常规样品采购');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierSku, setSupplierSku] = useState('');
  const [modelName, setModelName] = useState('');
  const [version, setVersion] = useState('Kit 散件');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [shippingCost, setShippingCost] = useState('0');
  const [payer, setPayer] = useState('self');
  const [status, setStatus] = useState('in_stock');
  const [soldRevenue, setSoldRevenue] = useState('0');
  const [leadTime, setLeadTime] = useState('');
  const [notes, setNotes] = useState('');
  const [productId, setProductId] = useState<number | null>(null);
  const [productLabel, setProductLabel] = useState('');
  const [prodQuery, setProdQuery] = useState('');
  const [prodResults, setProdResults] = useState<FinanceProductCostRow[]>([]);
  const [syncProductCost, setSyncProductCost] = useState(true);
  const [syncReimbursement, setSyncReimbursement] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await FinanceService.listSamples();
      setRows(data);
    } catch (err: any) {
      toast.error(err?.message || '加载样品存货失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen || !prodQuery.trim()) {
      setProdResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await FinanceService.listProductCosts({ search: prodQuery.trim(), page_size: 8 });
        setProdResults(res.items || []);
      } catch {
        // ignore search errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [modalOpen, prodQuery]);

  const openCreate = () => {
    setEditing(null);
    setBatchName('常规样品采购');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setSupplierSku('');
    setModelName('');
    setVersion('Kit 散件');
    setQuantity('1');
    setUnitCost('');
    setShippingCost('0');
    setPayer('self');
    setStatus('in_stock');
    setSoldRevenue('0');
    setLeadTime('');
    setNotes('');
    setProductId(null);
    setProductLabel('');
    setProdQuery('');
    setSyncProductCost(true);
    setSyncReimbursement(false);
    setModalOpen(true);
  };

  const openEdit = (r: FinanceSampleItem) => {
    setEditing(r);
    setBatchName(r.batch_name || '');
    setPurchaseDate(r.purchase_date || '');
    setSupplierSku(r.supplier_sku || '');
    setModelName(r.model_name || '');
    setVersion(r.version || 'Kit 散件');
    setQuantity(String(r.quantity || 1));
    setUnitCost(String(r.unit_cost_cny || 0));
    setShippingCost(String(r.shipping_cost_cny || 0));
    setPayer(r.payer || 'self');
    setStatus(r.status || 'in_stock');
    setSoldRevenue(String(r.sold_revenue_cny || 0));
    setLeadTime(r.lead_time || '');
    setNotes(r.notes || '');
    setProductId(r.product_id || null);
    setProductLabel(r.product ? `${r.product.sku} - ${r.product.name}` : '');
    setProdQuery('');
    setSyncProductCost(true);
    setSyncReimbursement(false);
    setModalOpen(true);
  };

  const handleQuickStatus = async (r: FinanceSampleItem, newStatus: string) => {
    try {
      await FinanceService.updateSample(r.id, {
        batch_name: r.batch_name,
        purchase_date: r.purchase_date,
        supplier_sku: r.supplier_sku,
        model_name: r.model_name,
        version: r.version,
        product_id: r.product_id ?? null,
        quantity: r.quantity,
        unit_cost_cny: r.unit_cost_cny,
        shipping_cost_cny: r.shipping_cost_cny,
        total_cost_cny: r.total_cost_cny,
        lead_time: r.lead_time,
        payer: r.payer,
        payment_status: r.payment_status,
        status: newStatus,
        sold_revenue_cny: r.sold_revenue_cny,
        notes: r.notes,
      });
      toast.success('样品状态已更新');
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '更新状态失败');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelName.trim()) {
      toast.error('请填写型号名称');
      return;
    }
    setSaving(true);
    const qty = Number(quantity) || 1;
    const uCost = Number(unitCost) || 0;
    const sCost = Number(shippingCost) || 0;
    const total = Math.round((qty * uCost + sCost) * 100) / 100;
    try {
      const payload = {
        batch_name: batchName.trim(),
        purchase_date: purchaseDate,
        supplier_sku: supplierSku.trim(),
        model_name: modelName.trim(),
        version: version.trim(),
        product_id: productId,
        quantity: qty,
        unit_cost_cny: uCost,
        shipping_cost_cny: sCost,
        total_cost_cny: total,
        lead_time: leadTime.trim(),
        payer,
        status,
        sold_revenue_cny: Number(soldRevenue) || 0,
        notes: notes.trim(),
        sync_product_cost: syncProductCost && !!productId && uCost > 0,
        sync_reimbursement: !editing && syncReimbursement && payer === 'self',
      };
      if (editing) {
        await FinanceService.updateSample(editing.id, payload);
        toast.success('样品台账已更新');
      } else {
        await FinanceService.createSample(payload);
        toast.success('已新增样品存货记录');
      }
      setModalOpen(false);
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: FinanceSampleItem) => {
    if (!window.confirm(`确定删除样品「${r.model_name}」（${formatCNY(r.total_cost_cny)}）？`)) return;
    try {
      await FinanceService.deleteSample(r.id);
      toast.success('已删除');
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '删除失败');
    }
  };

  const totalCost = rows.reduce((acc, r) => acc + Number(r.total_cost_cny || 0), 0);
  const totalQty = rows.reduce((acc, r) => acc + Number(r.quantity || 0), 0);
  const linkedCount = rows.filter((r) => !!r.product_id).length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
          <span>样品批次行：<strong className="text-gray-900 text-sm">{rows.length}</strong> 条</span>
          <span>累计件数：<strong className="text-gray-900 text-sm">{totalQty}</strong> 台/套</span>
          <span>样品总成本：<strong className="text-red-700 text-sm">{formatCNY(totalCost)}</strong></span>
          <span>已关联商城 SKU：<strong className="text-emerald-700 text-sm">{linkedCount}</strong> 条</span>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <PlusIcon className="h-4 w-4" />
          新增样品 / 存货采购
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-sm text-gray-500">加载样品存货台账...</div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">批次 / 日期</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">型号 / 版本 / 供应商码</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">关联商城商品</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">拿货底价 + 运费</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">支付方</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">当前状态</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {rows.map((r) => {
                  const stObj = STATUS_OPTIONS.find((s) => s.value === r.status) || STATUS_OPTIONS[0];
                  return (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-gray-900 text-xs">{r.batch_name}</div>
                        <div className="text-[11px] text-gray-500">{r.purchase_date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{r.model_name}</div>
                        <div className="text-xs text-gray-500 flex items-center gap-2 mt-0.5">
                          <span>{r.version}</span>
                          {r.supplier_sku && <span className="font-mono bg-gray-100 px-1.5 rounded text-[11px]">{r.supplier_sku}</span>}
                          <span>×{r.quantity}</span>
                        </div>
                        {r.notes && <div className="text-xs text-amber-700 mt-0.5">{r.notes}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {r.product ? (
                          <Link
                            href={`/admin/products/${r.product.id}/edit`}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 max-w-[200px]"
                            title={r.product.name}
                          >
                            <LinkIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{r.product.sku}</span>
                          </Link>
                        ) : (
                          <span className="text-xs text-gray-400">未关联 SKU</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="font-bold text-gray-900">{formatCNY(r.total_cost_cny)}</div>
                        <div className="text-[11px] text-gray-500">
                          单价 {formatCNY(r.unit_cost_cny)}
                          {r.shipping_cost_cny > 0 ? ` + 运 ${formatCNY(r.shipping_cost_cny)}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-600">
                        {r.payer === 'investor' ? '妈妈直付' : r.payer === 'company' ? '公司公账' : '本人支付'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={r.status}
                          onChange={(e) => handleQuickStatus(r, e.target.value)}
                          className={`rounded-md border px-2 py-1 text-xs font-medium ${stObj.cls}`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                        {r.status === 'sold' && r.sold_revenue_cny > 0 && (
                          <div className="text-[11px] text-emerald-700 mt-0.5">回款 {formatCNY(r.sold_revenue_cny)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => openEdit(r)} className="p-1.5 text-gray-500 hover:text-gray-900 rounded hover:bg-gray-100">
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDelete(r)} className="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-red-50">
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add/Edit Sample Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-xl bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">{editing ? '编辑样品记录' : '新增样品 / 存货采购'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">采购批次名</label>
                  <input type="text" value={batchName} onChange={(e) => setBatchName(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">采购日期</label>
                  <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">发动机 / 配件型号 *</label>
                  <input type="text" value={modelName} onChange={(e) => setModelName(e.target.value)} placeholder="例：TOYAN FS-L200AC-OT 升级版" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">版本形态</label>
                  <select value={version} onChange={(e) => setVersion(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="Kit 散件">Kit 散件</option>
                    <option value="成品">成品</option>
                    <option value="配件">配件/启动包</option>
                    <option value="整车/RC">整车/RC</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">供应商编码</label>
                  <input type="text" value={supplierSku} onChange={(e) => setSupplierSku(e.target.value)} placeholder="选填" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">数量</label>
                  <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">拿货单价 (¥)</label>
                  <input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">国内运费 (¥)</label>
                  <input type="number" step="0.01" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">支付方</label>
                  <select value={payer} onChange={(e) => setPayer(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="self">本人支付</option>
                    <option value="investor">妈妈直付</option>
                    <option value="company">公司公账</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">当前状态</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">售出回款 (¥)</label>
                  <input type="number" step="0.01" value={soldRevenue} onChange={(e) => setSoldRevenue(e.target.value)} placeholder="售出后填" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              {/* Link Product Picker */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">关联商城 SKU（用于自动同步商品底价）</label>
                {productId ? (
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <span className="truncate font-medium text-slate-800">{productLabel || `Product #${productId}`}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setProductId(null);
                        setProductLabel('');
                      }}
                      className="text-red-600 hover:underline ml-2 shrink-0"
                    >
                      取消关联
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="text"
                      value={prodQuery}
                      onChange={(e) => setProdQuery(e.target.value)}
                      placeholder="输入型号或 SKU 搜索关联商城商品（如 V800 / L200 / HM-01）..."
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                    {prodResults.length > 0 && (
                      <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-md divide-y divide-gray-100">
                        {prodResults.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setProductId(p.id);
                              setProductLabel(`${p.sku} - ${p.name}`);
                              setProdResults([]);
                              setProdQuery('');
                            }}
                            className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex justify-between gap-2"
                          >
                            <span className="truncate font-medium text-gray-900">{p.sku} · {p.name}</span>
                            <span className="text-gray-500 shrink-0">${p.price_usd}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {productId && (
                  <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={syncProductCost} onChange={(e) => setSyncProductCost(e.target.checked)} className="rounded border-gray-300 text-red-600" />
                    同步将拿货单价（¥{unitCost || 0}）写入该商城 SKU 的采购底价
                  </label>
                )}
                {!editing && payer === 'self' && (
                  <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={syncReimbursement} onChange={(e) => setSyncReimbursement(e.target.checked)} className="rounded border-gray-300 text-red-600" />
                    同时记入「应收妈妈垫付台账」
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">备注</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="交期、是否寄修、配件明细等" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                  取消
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                  {saving ? '保存中...' : '保存样品记录'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
