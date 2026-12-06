'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import {
  ArrowRightIcon,
  ClipboardDocumentIcon,
  MagnifyingGlassIcon,
  ShoppingBagIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import AccountShell, {
  formatOrderStatusBadge,
  formatPaymentStatusBadge,
} from '@/components/account/AccountShell';
import { CustomerService } from '@/services/customer.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import type { Order } from '@/types';
import { cn, formatCurrency, getDefaultProductImageWithSku, getProductImageUrl } from '@/lib/utils';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function OrdersPage() {
  const { href } = usePublicI18n();
  const { isAuthenticated } = useCustomer();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const data = await CustomerService.getMyOrders();
      setOrders(data || []);
    } catch (error) {
      console.error('Failed to load orders:', error);
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadOrders();
  }, [isAuthenticated, loadOrders]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      const s = String(o.status || 'pending').toLowerCase();
      map[s] = (map[s] || 0) + 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesFilter = filter === 'all' || String(order.status).toLowerCase() === filter;
      if (!matchesFilter) return false;
      if (!q) return true;
      const inItems = (order.items || []).some(
        (it) =>
          (it.product?.name || '').toLowerCase().includes(q) ||
          (it.product?.sku || '').toLowerCase().includes(q),
      );
      return (
        order.order_number.toLowerCase().includes(q) ||
        (order.tracking_number || '').toLowerCase().includes(q) ||
        inItems
      );
    });
  }, [orders, filter, searchTerm]);

  const copyTracking = (code: string) => {
    void navigator.clipboard?.writeText(code);
    toast.success('Tracking number copied');
  };

  return (
    <AccountShell
      active="orders"
      title="My Orders"
      subtitle="View order details, copy tracking numbers, complete pending payments, or download matched manuals."
    >
      {/* Search + Status Filter Pills */}
      <div className="rounded-[16px] border border-[#e5d9c6] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)]">
        <div className="relative">
          <MagnifyingGlassIcon
            className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--site-muted)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by order #, product name, SKU, or tracking number…"
            className="w-full rounded-[11px] border border-[#e2d5c1] bg-[#faf6ef] py-2.5 pl-10 pr-9 text-sm text-[var(--site-ink)] placeholder:text-[var(--site-muted)]/75 focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--site-muted)] hover:bg-[#efe6d6]"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {STATUS_TABS.map((tab) => {
            const count = counts[tab.id] || 0;
            if (tab.id !== 'all' && count === 0 && filter !== tab.id) return null;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors',
                  active
                    ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white'
                    : 'border-[#e4d7c3] bg-[#faf5ec] text-[var(--site-ink)] hover:border-[var(--site-ink)]/40',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'font-mono text-[10px]',
                    active ? 'text-white/80' : 'text-[var(--site-muted)]',
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive Order Cards List (clean on both mobile and desktop) */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-[16px] border border-[#e5d9c6] bg-white" />
          ))}
        </div>
      ) : filteredOrders.length > 0 ? (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const st = formatOrderStatusBadge(order.status);
            const pm = formatPaymentStatusBadge(order.payment_status);
            const items = order.items || [];
            const itemCount = items.reduce((sum, it) => sum + (it.quantity || 1), 0);
            const needsPayment = order.status === 'pending' && order.payment_status === 'pending';

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)] transition-colors hover:border-[#d5c4a8]"
              >
                {/* Top Summary Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f1e8d9] bg-[#fdfaf5] px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={href(`/account/orders/${order.id}`)}
                      className="font-mono text-sm font-extrabold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                    >
                      #{order.order_number}
                    </Link>
                    <span className="text-xs text-[var(--site-muted)]">
                      {new Date(order.created_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pm.cls}`}>
                      {pm.label}
                    </span>
                  </div>
                </div>

                {/* Items Preview + Actions */}
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    {items.slice(0, 2).map((item) => {
                      const img = item.product
                        ? getProductImageUrl(
                            item.product.image_urls || item.product.images || [],
                            getDefaultProductImageWithSku(item.product.sku),
                          )
                        : '';
                      return (
                        <div key={item.id} className="flex items-center gap-3">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[9px] border border-[#e7dcc9] bg-[#faf5ec]">
                            {img ? (
                              <Image
                                src={img}
                                alt={item.product?.name || 'Product'}
                                fill
                                sizes="48px"
                                className="object-contain p-1"
                                unoptimized={String(img).startsWith('/uploads/')}
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[var(--site-muted)]">
                                <ShoppingBagIcon className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-[var(--site-ink)]">
                              {item.product?.name || `Product #${item.product_id}`}
                            </p>
                            <p className="text-xs text-[var(--site-muted)]">
                              Qty {item.quantity} · {formatCurrency(item.total_price)}
                              {item.variant_name ? ` · ${item.variant_name}` : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {items.length > 2 ? (
                      <p className="text-xs font-semibold text-[var(--site-muted)]">
                        + {items.length - 2} more item{items.length - 2 === 1 ? '' : 's'} ({itemCount} total)
                      </p>
                    ) : null}

                    {order.tracking_number ? (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => copyTracking(order.tracking_number!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6dac6] bg-[#faf5ec] px-2.5 py-1 text-xs font-semibold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                        >
                          <span className="text-[var(--site-muted)]">
                            {order.shipping_carrier ? `${order.shipping_carrier}:` : 'Tracking:'}
                          </span>
                          <span className="font-mono">{order.tracking_number}</span>
                          <ClipboardDocumentIcon className="h-3.5 w-3.5 text-[var(--site-muted)]" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-[#f1e8d9] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--site-muted)]">
                        Total
                      </p>
                      <p className="kv-display text-lg font-extrabold text-[var(--site-ink)]">
                        {formatCurrency(order.total_amount)}
                      </p>
                    </div>
                    <Link
                      href={href(`/account/orders/${order.id}`)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2 text-xs font-extrabold transition-colors',
                        needsPayment
                          ? 'bg-[var(--site-primary)] text-white hover:bg-[var(--site-primary-strong)]'
                          : 'border border-[#dfd2be] bg-[#faf5ec] text-[var(--site-ink)] hover:border-[var(--site-ink)] hover:bg-white',
                      )}
                    >
                      <span>{needsPayment ? 'Complete Payment' : 'View Details'}</span>
                      <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[16px] border border-dashed border-[#dfd2be] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fdf1ee] text-[var(--site-primary)]">
            <ShoppingBagIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-[var(--site-ink)]">
            {searchTerm || filter !== 'all' ? 'No matching orders' : 'No orders yet'}
          </h3>
          <p className="mt-1 text-xs text-[var(--site-muted)] sm:text-sm">
            {searchTerm || filter !== 'all'
              ? 'Try clearing your search or selecting All orders.'
              : 'Browse our working model engines, kits, and spare parts to get started.'}
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            {searchTerm || filter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearchTerm('');
                }}
                className="rounded-[11px] border border-[#dfd2be] bg-[#faf5ec] px-4 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
              >
                Reset Filters
              </button>
            ) : (
              <Link
                href={href('/products')}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--site-primary-strong)]"
              >
                <span>Browse Products</span>
                <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}
    </AccountShell>
  );
}
