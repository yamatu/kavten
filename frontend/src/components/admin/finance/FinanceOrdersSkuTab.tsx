'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  MagnifyingGlassIcon,
  PencilSquareIcon,
  CheckIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  FinanceService,
  FinanceOrderProfitRow,
  FinanceProductCostRow,
  FinanceSummary,
  formatCNY,
  formatUSD,
} from '@/services/finance.service';

interface Props {
  summary: FinanceSummary;
  onRefresh: () => void;
}

const BRAND_OPTIONS = ['all', 'TOYAN', 'TECHING', 'CISON', 'ENJOMOR', 'RETROL', 'KAVTEN', 'SEMTO', 'MUSA', 'MICRO'];

export default function FinanceOrdersSkuTab({ summary, onRefresh }: Props) {
  // Orders state
  const [orders, setOrders] = useState<FinanceOrderProfitRow[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState('all');

  // Edit Order Cost Modal
  const [editingOrder, setEditingOrder] = useState<FinanceOrderProfitRow | null>(null);
  const [shipCost, setShipCost] = useState('0');
  const [extraCost, setExtraCost] = useState('0');
  const [payFeeUsd, setPayFeeUsd] = useState('0');
  const [fxRate, setFxRate] = useState('6.6642');
  const [costNotes, setCostNotes] = useState('');
  const [syncProductCosts, setSyncProductCosts] = useState(true);
  const [itemCosts, setItemCosts] = useState<Record<number, string>>({});
  const [savingOrder, setSavingOrder] = useState(false);

  // SKU Cost Manager state
  const [skuRows, setSkuRows] = useState<FinanceProductCostRow[]>([]);
  const [skuTotal, setSkuTotal] = useState(0);
  const [skuPage, setSkuPage] = useState(1);
  const [skuTotalPages, setSkuTotalPages] = useState(1);
  const [skuLoading, setSkuLoading] = useState(true);
  const [skuSearch, setSkuSearch] = useState('');
  const [skuBrand, setSkuBrand] = useState('all');
  const [skuMissing, setSkuMissing] = useState<'all' | 'true' | 'false'>('all');
  const [dirtyCosts, setDirtyCosts] = useState<Record<number, string>>({});
  const [savingBatch, setSavingBatch] = useState(false);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const data = await FinanceService.listOrderProfits({ status: orderStatus, search: orderSearch });
      setOrders(data);
    } catch (err: any) {
      toast.error(err?.message || '加载订单利润表失败');
    } finally {
      setOrdersLoading(false);
    }
  }, [orderStatus, orderSearch]);

  const loadSkuCosts = useCallback(async () => {
    setSkuLoading(true);
    try {
      const data = await FinanceService.listProductCosts({
        page: skuPage,
        page_size: 25,
        brand: skuBrand,
        missing_cost: skuMissing,
        search: skuSearch,
      });
      setSkuRows(data.items || []);
      setSkuTotal(data.total || 0);
      setSkuTotalPages(Math.max(1, data.total_pages || 1));
    } catch (err: any) {
      toast.error(err?.message || '加载 SKU 底价失败');
    } finally {
      setSkuLoading(false);
    }
  }, [skuPage, skuBrand, skuMissing, skuSearch]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    loadSkuCosts();
  }, [loadSkuCosts]);

  const openOrderModal = (row: FinanceOrderProfitRow) => {
    setEditingOrder(row);
    setShipCost(String(row.actual_shipping_cost_cny || 0));
    setExtraCost(String(row.extra_cost_cny || 0));
    setPayFeeUsd(String(row.payment_fee_usd || 0));
    setFxRate(String(row.fx_rate || summary.settings.usd_to_cny_rate));
    setCostNotes(row.cost_notes || '');
    setSyncProductCosts(true);
    const map: Record<number, string> = {};
    for (const it of row.items || []) {
      map[it.id] = it.unit_cost_cny > 0 ? String(it.unit_cost_cny) : '';
    }
    setItemCosts(map);
  };

  const handleSaveOrderCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingOrder(true);
    try {
      const itemsPayload = (editingOrder.items || [])
        .map((it) => ({
          order_item_id: it.id,
          unit_cost_cny: Number(itemCosts[it.id] || 0),
        }))
        .filter((x) => !Number.isNaN(x.unit_cost_cny) && x.unit_cost_cny >= 0);

      await FinanceService.updateOrderCosts(editingOrder.id, {
        actual_shipping_cost_cny: Number(shipCost) || 0,
        extra_cost_cny: Number(extraCost) || 0,
        payment_fee_usd: Number(payFeeUsd) || 0,
        fx_rate_to_cny: Number(fxRate) || summary.settings.usd_to_cny_rate,
        cost_notes: costNotes,
        sync_product_costs: syncProductCosts,
        items: itemsPayload,
      });
      toast.success(`订单 #${editingOrder.order_number} 成本与利润已更新`);
      setEditingOrder(null);
      loadOrders();
      loadSkuCosts();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存订单成本失败');
    } finally {
      setSavingOrder(false);
    }
  };

  const dirtyCount = Object.keys(dirtyCosts).length;

  const handleSaveBatchSku = async () => {
    const items = Object.entries(dirtyCosts)
      .map(([pid, val]) => ({ product_id: Number(pid), cost_price_cny: Number(val) }))
      .filter((x) => x.product_id > 0 && !Number.isNaN(x.cost_price_cny) && x.cost_price_cny >= 0);
    if (items.length === 0) return;
    setSavingBatch(true);
    try {
      const res = await FinanceService.batchUpdateProductCosts(items);
      toast.success(`已批量更新 ${res.updated} 个 SKU 采购底价`);
      setDirtyCosts({});
      loadSkuCosts();
      loadOrders();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '批量保存失败');
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* How Procurement + Shipping + Startup Cost Connect */}
      <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">采购拿货价、国际运费与前期启动成本如何联动核算？</h3>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="rounded-lg bg-white p-3.5 border border-slate-200/80">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[11px] font-bold mr-1.5">1</span>
            <strong className="text-slate-900">维护 SKU 人民币底价（下方表）</strong>
            <p className="mt-1.5 leading-relaxed">
              新单生成时自动把商品底价快照进订单（日后工厂涨价也不影响历史毛利）；暂未填底价的 SKU 先按设定毛利率估算并标黄提醒。
            </p>
          </div>
          <div className="rounded-lg bg-white p-3.5 border border-slate-200/80">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[11px] font-bold mr-1.5">2</span>
            <strong className="text-slate-900">发货后 10 秒补录实际运费</strong>
            <p className="mt-1.5 leading-relaxed">
              每笔订单点「补录运费/成本」填入货代实收运费（RMB）与 PayPal 实扣费，立刻得出该单真实毛利 = 实收RMB − 采购底价 − 运费 − 手续费。
            </p>
          </div>
          <div className="rounded-lg bg-white p-3.5 border border-slate-200/80">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white text-[11px] font-bold mr-1.5">3</span>
            <strong className="text-slate-900">自动结算净利润与回本进度</strong>
            <p className="mt-1.5 leading-relaxed">
              所有订单毛利减去正式经营期月租/广告/杂费 = <strong>经营净利润</strong>；累计毛利同步冲抵前期 <strong>{formatCNY(summary.startup_overview.total_investment_cny)}</strong> 启动投入。
            </p>
          </div>
        </div>
      </div>

      {/* Section A: Order Profit Ledger */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-gray-900">订单利润与实付运费台账</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              每单实收美金自动按汇率折算人民币，支持逐单录入实际货代运费与拿货底价
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="搜订单号/客户..."
                className="pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-slate-500 w-44"
              />
            </div>
            <select
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm bg-white"
            >
              <option value="all">全部订单状态</option>
              <option value="paid">已付款</option>
              <option value="processing">处理中</option>
              <option value="shipped">已发货</option>
              <option value="delivered">已送达</option>
              <option value="pending">待付款</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {ordersLoading ? (
            <div className="p-10 text-center text-sm text-gray-500">正在加载订单利润数据...</div>
          ) : orders.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-gray-700">当前暂无匹配订单</p>
              <p className="mt-1 text-xs text-gray-500">
                商城产生第一笔订单后，这里会自动拉取订单金额并计算采购成本、运费与真实毛利。你可以先在下方完善主力 SKU 的人民币采购底价。
              </p>
            </div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">订单号 / 客户</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">状态 / 国家</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">净实收</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">采购成本</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">实付运费+杂费</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">支付手续费</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">单笔毛利</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">#{o.order_number}</div>
                      <div className="text-xs text-gray-500 truncate max-w-[180px]">{o.customer_name || o.customer_email}</div>
                      <div className="text-[11px] text-gray-400">{new Date(o.created_at).toLocaleDateString('zh-CN')}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {o.status} / {o.payment_status}
                      </span>
                      {o.shipping_country && <div className="text-xs text-gray-500 mt-1">{o.shipping_country}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-gray-900">{formatCNY(o.net_revenue_cny)}</div>
                      <div className="text-xs text-gray-500">{formatUSD(o.total_amount_usd - o.refunded_amount_usd)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-medium text-gray-800">{formatCNY(o.cogs_cny)}</div>
                      {o.has_estimated_cogs && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded mt-0.5">
                          估算底价
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-medium text-gray-800">{formatCNY(o.actual_shipping_cost_cny + o.extra_cost_cny)}</div>
                      {o.missing_shipping_cost && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-red-700 bg-red-50 px-1.5 py-0.5 rounded mt-0.5">
                          <ExclamationTriangleIcon className="h-3 w-3" /> 待补录运费
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="text-gray-800">{formatCNY(o.payment_fee_cny)}</div>
                      {o.payment_fee_estimated && <div className="text-[11px] text-gray-400">估算</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className={`font-bold ${o.gross_profit_cny >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {formatCNY(o.gross_profit_cny)}
                      </div>
                      <div className="text-xs text-gray-500">{o.gross_margin_pct.toFixed(1)}%</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrderModal(o)}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        <PencilSquareIcon className="h-3.5 w-3.5" />
                        补录成本/运费
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section B: SKU Bottom-Cost Manager */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-gray-900">商品库 SKU 人民币采购底价维护</h3>
              <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                已维护 {summary.sku_cost_coverage.products_with_cost} / {summary.sku_cost_coverage.total_active_products} 款
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              16 款首批主力样品已自动同步底价；修改任意底价后点右侧批量保存，实时预览每款商品理论毛利率
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={skuSearch}
                onChange={(e) => {
                  setSkuSearch(e.target.value);
                  setSkuPage(1);
                }}
                placeholder="搜型号 / SKU / 名称..."
                className="pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-slate-500 w-48"
              />
            </div>
            <select
              value={skuBrand}
              onChange={(e) => {
                setSkuBrand(e.target.value);
                setSkuPage(1);
              }}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white"
            >
              {BRAND_OPTIONS.map((b) => (
                <option key={b} value={b}>{b === 'all' ? '全部品牌' : b}</option>
              ))}
            </select>
            <select
              value={skuMissing}
              onChange={(e) => {
                setSkuMissing(e.target.value as 'all' | 'true' | 'false');
                setSkuPage(1);
              }}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="all">全部底价状态</option>
              <option value="false">已填底价</option>
              <option value="true">仅看未填底价</option>
            </select>
            <button
              type="button"
              disabled={dirtyCount === 0 || savingBatch}
              onClick={handleSaveBatchSku}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
            >
              <CheckIcon className="h-4 w-4" />
              {savingBatch ? '保存中...' : `保存修改 (${dirtyCount})`}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {skuLoading ? (
            <div className="p-10 text-center text-sm text-gray-500">加载商品底价表...</div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">品牌 / SKU</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">商品名称</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">商城售价 (USD / RMB)</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">采购底价 (RMB)</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">商品毛利（未扣运费）</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {skuRows.map((p) => {
                  const valStr = dirtyCosts[p.id] !== undefined ? dirtyCosts[p.id] : p.cost_price_cny ? String(p.cost_price_cny) : '';
                  const numCost = Number(valStr);
                  const hasValidCost = valStr !== '' && !Number.isNaN(numCost) && numCost > 0;
                  const liveMargin = hasValidCost && p.price_cny > 0 ? ((p.price_cny - numCost) / p.price_cny) * 100 : null;
                  const liveProfit = hasValidCost ? p.price_cny - numCost : null;
                  const isDirty = dirtyCosts[p.id] !== undefined;

                  return (
                    <tr key={p.id} className={isDirty ? 'bg-amber-50/40' : 'hover:bg-gray-50'}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 mr-1.5">
                          {p.brand || 'KAVTEN'}
                        </span>
                        <span className="text-xs font-mono text-gray-600">{p.sku}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-sm text-gray-900 line-clamp-1 max-w-md" title={p.name}>{p.name}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="font-medium text-gray-900">{formatUSD(p.price_usd)}</div>
                        <div className="text-xs text-gray-400">≈ {formatCNY(p.price_cny)}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center">
                          <span className="text-xs text-gray-400 mr-1">¥</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="填入底价"
                            value={valStr}
                            onChange={(e) => setDirtyCosts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            className={`w-28 rounded-md border px-2 py-1 text-right text-sm focus:outline-none ${
                              isDirty
                                ? 'border-amber-400 bg-white ring-1 ring-amber-300'
                                : hasValidCost
                                ? 'border-gray-300 bg-white'
                                : 'border-dashed border-gray-300 bg-gray-50'
                            }`}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {liveMargin !== null && liveProfit !== null ? (
                          <div>
                            <span
                              className={`font-semibold ${
                                liveMargin >= 35 ? 'text-emerald-700' : liveMargin >= 20 ? 'text-amber-700' : 'text-red-600'
                              }`}
                            >
                              {liveMargin.toFixed(1)}%
                            </span>
                            <div className="text-xs text-gray-400">{formatCNY(liveProfit)}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">未填底价</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div className="px-6 py-3 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-xs text-gray-600">
          <span>共 {skuTotal} 个在售商品 · 第 {skuPage} / {skuTotalPages} 页</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={skuPage <= 1}
              onClick={() => setSkuPage((p) => Math.max(1, p - 1))}
              className="rounded border border-gray-300 bg-white px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={skuPage >= skuTotalPages}
              onClick={() => setSkuPage((p) => Math.min(skuTotalPages, p + 1))}
              className="rounded border border-gray-300 bg-white px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      {/* Edit Order Costs Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <div>
                <h3 className="text-base font-semibold text-gray-900">补录订单成本与实付运费 #{editingOrder.order_number}</h3>
                <p className="text-xs text-gray-500">实收 {formatUSD(editingOrder.total_amount_usd - editingOrder.refunded_amount_usd)} · {editingOrder.shipping_country || '国际订单'}</p>
              </div>
              <button onClick={() => setEditingOrder(null)} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOrderCost} className="overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">实际国际运费 (RMB ¥)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={shipCost}
                    onChange={(e) => setShipCost(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">额外包装/配件/关税 (RMB ¥)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={extraCost}
                    onChange={(e) => setExtraCost(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">PayPal 实扣手续费 (USD $)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={payFeeUsd}
                    onChange={(e) => setPayFeeUsd(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">本单结算汇率 (USD → CNY)</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="1"
                    value={fxRate}
                    onChange={(e) => setFxRate(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {editingOrder.items && editingOrder.items.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-gray-700">订单商品单件采购底价 (RMB ¥)</label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncProductCosts}
                        onChange={(e) => setSyncProductCosts(e.target.checked)}
                        className="rounded border-gray-300 text-red-600"
                      />
                      同步更新商品库默认 SKU 底价
                    </label>
                  </div>
                  <div className="space-y-2 rounded-lg border border-gray-200 p-3 bg-gray-50">
                    {editingOrder.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-3 bg-white p-2.5 rounded border border-gray-100">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-gray-900 truncate">{it.product_name}</div>
                          <div className="text-[11px] text-gray-500">SKU: {it.sku || '-'} · 数量 ×{it.quantity} · 售价 {formatUSD(it.unit_price_usd)}</div>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-gray-400">¥</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="单件底价"
                            value={itemCosts[it.id] ?? ''}
                            onChange={(e) => setItemCosts((prev) => ({ ...prev, [it.id]: e.target.value }))}
                            className="w-28 rounded border border-gray-300 px-2 py-1 text-right text-sm"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">成本与运费备注（如：云途特货 2.4kg）</label>
                <input
                  type="text"
                  value={costNotes}
                  onChange={(e) => setCostNotes(e.target.value)}
                  placeholder="例：云途带电专线 185元 + 加厚泡沫箱 12元"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingOrder ? '保存中...' : '保存并重算毛利'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
