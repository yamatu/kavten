'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import {
  ArrowPathIcon,
  BellAlertIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  PaperAirplaneIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getErrorMessage } from '@/lib/errors';
import { StockNotifyService, type StockNotifyStatus } from '@/services/stock-notify.service';

const PAGE_SIZE = 50;

function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function StockNotificationsPage() {
  const { locale } = useAdminI18n();
  const L = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'' | StockNotifyStatus>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['admin', 'stock-notifications', status, query, page],
    queryFn: () => StockNotifyService.list({ status: status || undefined, q: query || undefined, page, page_size: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'stock-notifications'] });

  const sendMutation = useMutation({
    mutationFn: (productId?: number) => StockNotifyService.send(productId),
    onSuccess: (res) => {
      if (res.sent === 0 && res.failed === 0) {
        toast(L('没有可发送的通知：对应商品还没到货。', 'Nothing to send: those products are still sold out.'));
      } else {
        toast.success(L(`已发送 ${res.sent} 封，失败 ${res.failed} 封`, `Sent ${res.sent}, failed ${res.failed}`));
      }
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err, L('发送失败', 'Send failed'))),
  });
  const retryMutation = useMutation({
    mutationFn: (id: number) => StockNotifyService.retry(id),
    onSuccess: () => { toast.success(L('已重新加入发送队列', 'Queued again')); refresh(); },
    onError: (err) => toast.error(getErrorMessage(err, L('操作失败', 'Failed'))),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: number) => StockNotifyService.remove(id),
    onSuccess: () => { toast.success(L('已删除', 'Deleted')); refresh(); },
    onError: (err) => toast.error(getErrorMessage(err, L('删除失败', 'Delete failed'))),
  });

  const summary = data?.summary || { pending: 0, sent: 0, failed: 0 };
  const products = data?.products || [];
  const items = data?.items || [];
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / PAGE_SIZE));
  const emailEnabled = data?.email_enabled ?? true;
  const readyCount = products.filter((p) => p.product_stock > 0).reduce((n, p) => n + p.pending, 0);

  const statusBadge = (s: StockNotifyStatus) => {
    const map: Record<StockNotifyStatus, [string, string]> = {
      pending: [L('等待到货', 'Waiting'), 'bg-amber-100 text-amber-800'],
      sent: [L('已发送', 'Sent'), 'bg-green-100 text-green-800'],
      failed: [L('发送失败', 'Failed'), 'bg-red-100 text-red-700'],
    };
    const [label, cls] = map[s] || [s, 'bg-slate-100 text-slate-700'];
    return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
  };

  const tabs: Array<{ key: '' | StockNotifyStatus; label: string }> = [
    { key: '', label: L('全部', 'All') },
    { key: 'pending', label: L('等待到货', 'Waiting') },
    { key: 'sent', label: L('已发送', 'Sent') },
    { key: 'failed', label: L('发送失败', 'Failed') },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
              <BellAlertIcon className="h-7 w-7 text-red-600" />
              {L('到货通知', 'Back-in-stock alerts')}
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              {L(
                '客户在售罄商品页留下邮箱。商品库存改为大于 0 后，系统每 10 分钟自动发一封到货邮件（每个订阅只发一次）。',
                'Shoppers leave their email on sold-out products. Once stock is above 0, an email goes out automatically every 10 minutes (once per signup).',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => sendMutation.mutate(undefined)}
            disabled={sendMutation.isPending || !emailEnabled || readyCount === 0}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PaperAirplaneIcon className="h-5 w-5" />
            {L(`立即发送已到货的通知（${readyCount}）`, `Send back-in-stock emails now (${readyCount})`)}
          </button>
        </div>

        {!emailEnabled ? (
          <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">{L('邮件功能未开启', 'Email is switched off')}</p>
              <p className="mt-0.5">
                {L('订阅会正常保存，但到货邮件不会发出。请先到', 'Signups are saved, but no emails will be sent. Turn it on under')}{' '}
                <Link href="/admin/email" className="font-semibold underline">{L('营销 → 邮件', 'Marketing → Email')}</Link>
                {L(' 配置并开启。', '.')}
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-3">
          {([
            ['pending', L('等待到货', 'Waiting'), 'text-amber-600'],
            ['sent', L('已发送', 'Sent'), 'text-green-600'],
            ['failed', L('发送失败', 'Failed'), 'text-red-600'],
          ] as const).map(([key, label, cls]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setStatus(key); setPage(1); }}
              className={`rounded-lg border bg-white p-4 text-left shadow-sm transition hover:border-gray-400 ${status === key ? 'border-gray-900' : 'border-gray-200'}`}
            >
              <p className="text-xs font-medium text-gray-500">{label}</p>
              <p className={`mt-1 text-2xl font-bold ${cls}`}>{summary[key] || 0}</p>
            </button>
          ))}
        </div>

        <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-4 py-3">
            <h2 className="font-semibold text-gray-900">{L('等待中的商品', 'Products with waiting shoppers')}</h2>
            <p className="text-xs text-gray-500">{L('按等待人数排序。库存补上后可单独立即发送。', 'Sorted by number of waiting shoppers. Restock, then send per product.')}</p>
          </div>
          {products.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-gray-500">{isLoading ? L('加载中…', 'Loading…') : L('暂时没有等待到货的订阅', 'No one is waiting right now')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-2">{L('商品', 'Product')}</th>
                    <th className="px-4 py-2">{L('当前库存', 'Stock')}</th>
                    <th className="px-4 py-2">{L('等待人数', 'Waiting')}</th>
                    <th className="px-4 py-2 text-right">{L('操作', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {products.map((p) => (
                    <tr key={p.product_id}>
                      <td className="max-w-xs px-4 py-2">
                        <p className="truncate font-medium text-gray-900">{p.product_name}</p>
                        <p className="text-xs text-gray-500">SKU: {p.product_sku}</p>
                      </td>
                      <td className="px-4 py-2">
                        {p.product_stock > 0
                          ? <span className="inline-flex items-center gap-1 font-semibold text-green-700"><CheckCircleIcon className="h-4 w-4" />{L(`已到货 ${p.product_stock}`, `In stock ${p.product_stock}`)}</span>
                          : <span className="font-semibold text-red-600">{L('售罄', 'Sold out')}</span>}
                      </td>
                      <td className="px-4 py-2 font-semibold">{p.pending}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => sendMutation.mutate(p.product_id)}
                            disabled={p.product_stock <= 0 || !emailEnabled || sendMutation.isPending}
                            title={p.product_stock <= 0 ? L('先把库存改为大于 0', 'Restock first') : undefined}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <PaperAirplaneIcon className="h-4 w-4" />{L('发送', 'Send')}
                          </button>
                          <Link href={`/admin/products/${p.product_id}/edit`} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                            <PencilSquareIcon className="h-4 w-4" />{L('改库存', 'Edit stock')}
                          </Link>
                          <a href={`/products/${p.product_slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-md border border-gray-300 p-1 text-gray-600 hover:bg-gray-50" title={L('查看前台页面', 'View on store')}>
                            <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-200 px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-1">
              {tabs.map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => { setStatus(tab.key); setPage(1); }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${status === tab.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={L('搜索邮箱 / 商品 / SKU', 'Search email / product / SKU')}
                  className="w-64 max-w-full rounded-md border border-gray-300 py-1.5 pl-8 pr-2 text-sm"
                />
              </div>
              <button type="submit" className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white">{L('搜索', 'Search')}</button>
              {isFetching ? <ArrowPathIcon className="h-4 w-4 animate-spin text-gray-400" /> : null}
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">{L('邮箱', 'Email')}</th>
                  <th className="px-4 py-2">{L('商品', 'Product')}</th>
                  <th className="px-4 py-2">{L('状态', 'Status')}</th>
                  <th className="px-4 py-2">{L('登记时间', 'Signed up')}</th>
                  <th className="px-4 py-2">{L('发送时间', 'Emailed')}</th>
                  <th className="px-4 py-2 text-right">{L('操作', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">{isLoading ? L('加载中…', 'Loading…') : L('没有记录', 'No signups')}</td></tr>
                ) : items.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2 font-medium text-gray-900">{row.email}</td>
                    <td className="max-w-xs px-4 py-2">
                      <p className="truncate text-gray-900">{row.product_name || `#${row.product_id}`}</p>
                      <p className="text-xs text-gray-500">
                        SKU: {row.product_sku}{row.variant_name ? ` · ${row.variant_name}` : ''}
                        {' · '}{row.product_stock > 0 ? L(`库存 ${row.product_stock}`, `stock ${row.product_stock}`) : L('售罄', 'sold out')}
                      </p>
                    </td>
                    <td className="px-4 py-2">
                      {statusBadge(row.status)}
                      {row.last_error ? <p className="mt-1 max-w-[16rem] truncate text-xs text-red-600" title={row.last_error}>{row.last_error}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-gray-600">{formatDate(row.created_at, locale)}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-gray-600">{formatDate(row.notified_at, locale)}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {row.status === 'failed' ? (
                          <button type="button" onClick={() => retryMutation.mutate(row.id)} className="rounded-md border border-gray-300 p-1 text-gray-600 hover:bg-gray-50" title={L('重新发送', 'Retry')}>
                            <ArrowPathIcon className="h-4 w-4" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => { if (window.confirm(L(`删除 ${row.email} 的这条订阅？`, `Delete the signup for ${row.email}?`))) deleteMutation.mutate(row.id); }}
                          className="rounded-md border border-gray-300 p-1 text-red-600 hover:bg-red-50"
                          title={L('删除', 'Delete')}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-sm">
              <span className="text-gray-500">{L(`共 ${data?.total || 0} 条，第 ${page}/${totalPages} 页`, `${data?.total || 0} total · page ${page} of ${totalPages}`)}</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-gray-300 px-3 py-1 disabled:opacity-40">{L('上一页', 'Prev')}</button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-gray-300 px-3 py-1 disabled:opacity-40">{L('下一页', 'Next')}</button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </AdminLayout>
  );
}
