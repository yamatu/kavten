'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  MagnifyingGlassIcon,
  EyeIcon,
  TruckIcon,
  ClipboardDocumentIcon,
  CurrencyDollarIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  ShoppingBagIcon,
  SparklesIcon,
  ArrowPathIcon,
  TrashIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import OrderDispatchDrawer, { formatShippingCopyText } from '@/components/admin/orders/OrderDispatchDrawer';
import { OrderService } from '@/services';
import { queryKeys } from '@/lib/react-query';
import { formatCurrency } from '@/lib/utils';
import { Order } from '@/types';

type PipelineTab = 'all' | 'to_pack' | 'processing' | 'shipped' | 'delivered' | 'unpaid' | 'refunded' | 'cancelled';

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending: { label: '待付款/待确认', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  confirmed: { label: '已确认待排单', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  processing: { label: '质检打包中', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  shipped: { label: '已发货运输中', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  delivered: { label: '已送达', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cancelled: { label: '已取消', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
};

const PAY_META: Record<string, { label: string; cls: string }> = {
  paid: { label: '已付款', cls: 'bg-emerald-100 text-emerald-800' },
  pending: { label: '待付款', cls: 'bg-amber-100 text-amber-800' },
  failed: { label: '支付失败', cls: 'bg-red-100 text-red-800' },
  refunded: { label: '已退款', cls: 'bg-gray-200 text-gray-700' },
  partially_refunded: { label: '部分退款', cls: 'bg-orange-100 text-orange-800' },
};

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<PipelineTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const pageSize = 20;

  const { data: counts, refetch: refetchCounts } = useQuery({
    queryKey: ['admin-orders-pipeline-counts'],
    queryFn: () => OrderService.getPipelineCounts(),
  });

  // Server-side status & fulfillment queue mapping (accurate pagination across all orders)
  const statusParam =
    activeTab === 'processing' || activeTab === 'shipped' || activeTab === 'delivered' || activeTab === 'cancelled'
      ? activeTab
      : '';
  const queueParam =
    activeTab === 'to_pack' || activeTab === 'unpaid' || activeTab === 'refunded'
      ? activeTab
      : '';

  const { data: ordersData, isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.orders.list({
      page: currentPage,
      page_size: pageSize,
      search: searchQuery,
      status: statusParam,
      queue: queueParam,
      tab: activeTab,
    }),
    queryFn: () =>
      OrderService.getOrders({
        page: currentPage,
        page_size: pageSize,
        search: searchQuery,
        status: statusParam,
        queue: queueParam,
      }),
  });

  const orders: Order[] = (ordersData as any)?.data || [];
  const totalItems = (ordersData as any)?.total || 0;
  const totalPages = Math.max(1, (ordersData as any)?.total_pages || Math.ceil(totalItems / pageSize));

  const pipelineTabs: Array<{ key: PipelineTab; label: string; count?: number; urgent?: boolean }> = [
    { key: 'all', label: '全部订单', count: counts?.all },
    { key: 'to_pack', label: '待排单 (已付款)', count: counts?.to_pack, urgent: (counts?.to_pack || 0) > 0 },
    { key: 'processing', label: '质检打包中', count: counts?.processing },
    { key: 'shipped', label: '已发货', count: counts?.shipped },
    { key: 'delivered', label: '已送达', count: counts?.delivered },
    { key: 'unpaid', label: '待付款', count: counts?.unpaid },
    { key: 'refunded', label: '退款记录', count: counts?.refunded },
    { key: 'cancelled', label: '已取消', count: counts?.cancelled },
  ];

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await OrderService.deleteOrder(deleteTarget.id, { force: OrderService.hasRefundHistory(deleteTarget) });
      toast.success(`订单 #${deleteTarget.order_number} 已永久删除`);
      setDeleteTarget(null);
      handleRefreshAll();
    } catch (err: any) {
      if (!err?._apiToastShown) {
        toast.error(err?.response?.data?.message || err?.message || '删除订单失败');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleRefreshAll = () => {
    refetch();
    refetchCounts();
    queryClient.invalidateQueries({ queryKey: queryKeys.orders.lists() });
  };

  if (error) {
    return (
      <AdminLayout>
        <div className="text-center py-16">
          <XCircleIcon className="h-12 w-12 text-red-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-gray-900">订单加载失败</h3>
          <p className="text-sm text-gray-500 mt-1">{(error as Error).message}</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <ShoppingBagIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">订单排单与发货工作台</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                一键推进排单/质检/填单发货，默认给客户发精美进度邮件，并同步记录实付运费到财务中心
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/finance?tab=orders"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <CurrencyDollarIcon className="h-4 w-4" />
              利润与运费账本 {(counts?.missing_shipping_cost || 0) > 0 ? `(${counts?.missing_shipping_cost} 单待补运费)` : ''}
            </Link>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <ArrowPathIcon className="h-4 w-4" />
              刷新
            </button>
          </div>
        </div>

        {/* Pipeline Status Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-gray-200 p-3 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            {pipelineTabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.key);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : t.urgent
                      ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? 'bg-white/20 text-white' : t.urgent ? 'bg-red-600 text-white' : 'bg-white text-gray-600'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="搜订单号 / 客户名 / 邮箱 / 运单号..."
              className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-1.5 text-xs focus:border-slate-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Orders Fulfillment Table */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-gray-500">正在加载订单列表...</div>
          ) : orders.length === 0 ? (
            <div className="p-14 text-center">
              <ShoppingBagIcon className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-700">当前筛选下暂无订单</p>
              <p className="text-xs text-gray-500 mt-1">可切换上方状态标签或清空搜索关键词查看全部订单</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">订单号 / 商品摘要</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">客户 & 目的地</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">付款 / 排单状态</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">物流单号 & 实付运费</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500">实付总额</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500">排单与操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {orders.map((order) => {
                    const st = STATUS_META[order.status] || { label: order.status, cls: 'bg-gray-100 text-gray-700 border-gray-200' };
                    const pay = PAY_META[order.payment_status] || { label: order.payment_status, cls: 'bg-gray-100 text-gray-700' };
                    const firstItem = order.items?.[0];
                    const totalQty = (order.items || []).reduce((s, it) => s + (it.quantity || 0), 0);

                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-mono text-xs font-bold text-slate-900">#{order.order_number}</div>
                          <div className="text-xs text-gray-700 truncate max-w-[230px] mt-0.5">
                            {firstItem?.product?.name || `${order.items?.length || 0} 件商品`}
                            {totalQty > 1 ? ` (共 ${totalQty} 件)` : ''}
                          </div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            {new Date(order.created_at).toLocaleString('zh-CN')}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="text-xs font-semibold text-gray-900">{order.customer_name || '-'}</div>
                          <div className="text-xs text-gray-500 truncate max-w-[180px]">{order.customer_email || '-'}</div>
                          {order.shipping_country && (
                            <span className="mt-1 inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              目的地: {order.shipping_country}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${pay.cls}`}>
                              {pay.label}
                            </span>
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-gray-500">
                            {order.customer_paid_email_sent_at && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700"><CheckCircleIcon className="h-3 w-3" />确认信</span>
                            )}
                            {order.shipped_email_sent_at && (
                              <span className="inline-flex items-center gap-0.5 text-blue-700"><TruckIcon className="h-3 w-3" />发货信</span>
                            )}
                            {order.review_invite_sent_at && (
                              <span className="inline-flex items-center gap-0.5 text-purple-700"><SparklesIcon className="h-3 w-3" />测评信</span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {order.tracking_number ? (
                            <div>
                              <div className="text-xs font-bold text-slate-800">{order.shipping_carrier || '国际快递'}</div>
                              <div className="font-mono text-xs text-red-700">{order.tracking_number}</div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              <ClockIcon className="h-3 w-3" /> 待填运单号
                            </span>
                          )}
                          <div className="mt-1 text-[11px]">
                            {order.actual_shipping_cost_cny && order.actual_shipping_cost_cny > 0 ? (
                              <span className="text-emerald-700 font-semibold">实付运费 ¥{order.actual_shipping_cost_cny.toFixed(2)}</span>
                            ) : order.payment_status === 'paid' ? (
                              <span className="text-gray-400">未录人民币运费</span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="text-sm font-bold text-slate-900 tabular-nums">{formatCurrency(order.total_amount || 0)}</div>
                          {(order.shipping_fee || 0) > 0 && (
                            <div className="text-[11px] text-gray-400">含运费 ${Number(order.shipping_fee).toFixed(2)}</div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveOrder(order)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 shadow-sm"
                            >
                              <TruckIcon className="h-3.5 w-3.5" />
                              排单 / 发货
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(formatShippingCopyText(order));
                                toast.success('已复制货代打单地址！');
                              }}
                              className="rounded-lg border border-gray-300 bg-white p-1.5 text-gray-600 hover:bg-gray-50"
                              title="复制发货地址"
                            >
                              <ClipboardDocumentIcon className="h-4 w-4" />
                            </button>
                            <Link
                              href={`/admin/orders/${order.id}`}
                              className="rounded-lg border border-gray-300 bg-white p-1.5 text-gray-600 hover:bg-gray-50"
                              title="查看订单详情 / 退款"
                            >
                              <EyeIcon className="h-4 w-4" />
                            </Link>
                            {OrderService.canDeleteOrder(order) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(order)}
                                className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                                title="永久删除订单"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="px-5 py-3 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-xs text-gray-600">
              <span>第 {currentPage} / {totalPages} 页 · 共 {totalItems} 笔订单</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-gray-300 bg-white px-2.5 py-1 disabled:opacity-40"
                >
                  上一页
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-gray-300 bg-white px-2.5 py-1 disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 1-Click Fulfillment & Dispatch Drawer */}
      <OrderDispatchDrawer
        order={activeOrder}
        onClose={() => setActiveOrder(null)}
        onUpdated={handleRefreshAll}
      />

      {/* Unified Delete Confirmation Dialog (supports force purge for settled refunded/cancelled orders) */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <ExclamationTriangleIcon className="h-6 w-6 text-red-600 shrink-0" />
              <h3 className="text-lg font-bold text-gray-900">永久删除订单</h3>
            </div>
            <p className="text-sm text-gray-600 mb-3">
              确定要永久删除订单 <span className="font-mono font-bold text-gray-900">#{deleteTarget.order_number}</span> 吗？此操作不可撤销。
            </p>
            {OrderService.hasRefundHistory(deleteTarget) && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 leading-relaxed">
                <strong>注意：</strong>该订单包含已完结的退款记录（已退 {formatCurrency(Number(deleteTarget.refunded_amount || 0))}）。确认删除将同时清理关联的退款记录、支付流水与商品明细（不影响 PayPal 官方账单）。
              </div>
            )}
            <div className="flex justify-end gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? '删除中...' : OrderService.hasRefundHistory(deleteTarget) ? '确认连同退款记录删除' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
