'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  LifebuoyIcon,
  ShoppingBagIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';
import AccountShell, {
  formatOrderStatusBadge,
  formatPaymentStatusBadge,
} from '@/components/account/AccountShell';
import { CustomerService, type CustomerAccountOverview } from '@/services/customer.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { formatCurrency, getDefaultProductImageWithSku, getProductImageUrl } from '@/lib/utils';

export default function AccountPage() {
  const { href } = usePublicI18n();
  const { isAuthenticated, customer } = useCustomer();
  const [overview, setOverview] = useState<CustomerAccountOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const data = await CustomerService.getOverview();
      setOverview(data);
    } catch (error) {
      console.error('Failed to load account overview:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadOverview();
  }, [isAuthenticated, loadOverview]);

  const copyTracking = (code: string) => {
    void navigator.clipboard?.writeText(code);
    toast.success('Tracking number copied');
  };

  const stats = overview?.stats;
  const recentOrders = overview?.recent_orders || [];
  const purchasedManuals = overview?.purchased_manuals || [];
  const profileIncomplete = !customer?.address || !customer?.country;

  return (
    <AccountShell
      active="overview"
      badges={{
        orders: stats?.active_orders || 0,
        manuals: stats?.purchased_manuals_count || 0,
        tickets: stats?.open_tickets || 0,
      }}
    >
      {/* Balanced 4-Card KPI Strip (2x2 mobile, 4-col desktop) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Link
          href={href('/account/orders')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)] transition-all hover:border-[var(--site-primary)]/60"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#fdf1ee] text-[var(--site-primary)]">
              <ShoppingBagIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRightIcon className="h-4 w-4 text-[var(--site-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[var(--site-muted)]">Total Orders</p>
          <p className="kv-display mt-0.5 text-2xl font-extrabold text-[var(--site-ink)]">
            {loading ? '—' : stats?.total_orders ?? 0}
          </p>
        </Link>

        <Link
          href={href('/account/orders')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)] transition-all hover:border-[var(--site-primary)]/60"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f1f6fa] text-sky-700">
              <TruckIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRightIcon className="h-4 w-4 text-[var(--site-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[var(--site-muted)]">In Progress</p>
          <p className="kv-display mt-0.5 text-2xl font-extrabold text-[var(--site-ink)]">
            {loading ? '—' : stats?.active_orders ?? 0}
          </p>
        </Link>

        <Link
          href={href('/account/manuals')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)] transition-all hover:border-[var(--site-primary)]/60"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#fdf6e4] text-amber-800">
              <DocumentTextIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRightIcon className="h-4 w-4 text-[var(--site-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[var(--site-muted)]">My PDF Manuals</p>
          <p className="kv-display mt-0.5 text-2xl font-extrabold text-[var(--site-ink)]">
            {loading ? '—' : stats?.purchased_manuals_count ?? 0}
          </p>
        </Link>

        <Link
          href={href('/account/tickets')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.2)] transition-all hover:border-[var(--site-primary)]/60"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f1f7f4] text-emerald-700">
              <LifebuoyIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowRightIcon className="h-4 w-4 text-[var(--site-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-semibold text-[var(--site-muted)]">Open Tickets</p>
          <p className="kv-display mt-0.5 text-2xl font-extrabold text-[var(--site-ink)]">
            {loading ? '—' : stats?.open_tickets ?? 0}
          </p>
        </Link>
      </div>

      {/* Recent Orders Card */}
      <section className="rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
        <div className="flex items-center justify-between border-b border-[#f1e8d9] px-5 py-4">
          <div>
            <h2 className="kv-display text-base font-extrabold text-[var(--site-ink)] sm:text-lg">
              Recent Orders
            </h2>
            <p className="text-xs text-[var(--site-muted)]">
              Track shipments, complete pending payments, and download manuals
            </p>
          </div>
          {recentOrders.length > 0 ? (
            <Link
              href={href('/account/orders')}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm"
            >
              <span>View all</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        <div className="p-5">
          {loading ? (
            <div className="space-y-3 py-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-[12px] bg-[#faf5ec]" />
              ))}
            </div>
          ) : recentOrders.length > 0 ? (
            <ul className="divide-y divide-[#f1e8d9]">
              {recentOrders.map((order) => {
                const st = formatOrderStatusBadge(order.status);
                const pm = formatPaymentStatusBadge(order.payment_status);
                const firstItem = order.items?.[0];
                const itemImg = firstItem?.product
                  ? getProductImageUrl(
                      firstItem.product.image_urls || firstItem.product.images || [],
                      getDefaultProductImageWithSku(firstItem.product.sku),
                    )
                  : '';
                const itemCount = (order.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0);
                const needsPayment = order.status === 'pending' && order.payment_status === 'pending';

                return (
                  <li key={order.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border border-[#e7dcc9] bg-[#faf5ec]">
                          {itemImg ? (
                            <Image
                              src={itemImg}
                              alt={firstItem?.product?.name || order.order_number}
                              fill
                              sizes="56px"
                              className="object-contain p-1"
                              unoptimized={String(itemImg).startsWith('/uploads/')}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--site-muted)]">
                              <ShoppingBagIcon className="h-6 w-6" aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={href(`/account/orders/${order.id}`)}
                              className="font-mono text-sm font-extrabold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                            >
                              #{order.order_number}
                            </Link>
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.cls}`}>
                              {pm.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--site-muted)]">
                            <span className="font-semibold text-[var(--site-ink)]">
                              {formatCurrency(order.total_amount)}
                            </span>
                            {' · '}
                            {itemCount} item{itemCount === 1 ? '' : 's'}
                            {' · '}
                            {new Date(order.created_at).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </p>
                          {order.tracking_number ? (
                            <button
                              type="button"
                              onClick={() => copyTracking(order.tracking_number!)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--site-muted)] hover:text-[var(--site-ink)]"
                            >
                              <span>Tracking:</span>
                              <span className="font-mono text-[var(--site-ink)]">{order.tracking_number}</span>
                              <ClipboardDocumentIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 pl-[70px] sm:pl-0">
                        {needsPayment ? (
                          <Link
                            href={href(`/account/orders/${order.id}`)}
                            className="inline-flex items-center gap-1 rounded-[10px] bg-[var(--site-primary)] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[var(--site-primary-strong)]"
                          >
                            <span>Pay Now</span>
                            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        ) : (
                          <Link
                            href={href(`/account/orders/${order.id}`)}
                            className="inline-flex items-center gap-1 rounded-[10px] border border-[#dfd2be] bg-[#faf5ec] px-3.5 py-2 text-xs font-bold text-[var(--site-ink)] transition-colors hover:border-[var(--site-ink)] hover:bg-white"
                          >
                            <span>View Details</span>
                            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-[12px] border border-dashed border-[#dfd2be] bg-[#fdfaf4] px-5 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fdf1ee] text-[var(--site-primary)]">
                <ShoppingBagIcon className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-sm font-extrabold text-[var(--site-ink)]">No orders yet</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[var(--site-muted)]">
                Once you place an order, you can track shipments, download official PDF engine manuals, and review your builds right here.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href={href('/products')}
                  className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--site-primary-strong)]"
                >
                  <span>Browse Engines &amp; Kits</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href={href('/manuals')}
                  className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#dfd2be] bg-white px-4 py-2.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                >
                  <DocumentTextIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
                  <span>Explore PDF Manuals</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Purchased Manuals Preview (when available) */}
      {purchasedManuals.length > 0 ? (
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
          <div className="flex items-center justify-between border-b border-[#f1e8d9] px-5 py-4">
            <div>
              <h2 className="kv-display text-base font-extrabold text-[var(--site-ink)] sm:text-lg">
                Your Engine PDF Manuals
              </h2>
              <p className="text-xs text-[var(--site-muted)]">
                Official assembly manuals &amp; wiring diagrams matched to your orders
              </p>
            </div>
            <Link
              href={href('/account/manuals')}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)] hover:underline"
            >
              <span>All {purchasedManuals.length}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <ul className="divide-y divide-[#f1e8d9] px-5">
            {purchasedManuals.slice(0, 3).map((m) => (
              <li key={m.id} className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    href={href(`/manuals/${m.slug}`)}
                    className="block truncate text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                  >
                    {m.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--site-muted)]">
                    {m.model_code} · {m.language === 'CN' ? '中文 CN' : 'English EN'}
                    {m.pages > 0 ? ` · ${m.pages} pages` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={m.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-[9px] bg-[var(--site-ink)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--site-primary)]"
                  >
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View</span>
                  </a>
                  <a
                    href={m.download_url}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-[#dfd2be] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                  >
                    <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PDF</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Minimalist Workshop Quick Actions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          href={href('/manuals')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-all hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#fdf6e4] text-amber-800">
            <BookOpenIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
            Official PDF Library
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--site-muted)]">
            Search official factory manuals, CDI wiring diagrams &amp; exploded views by model code.
          </p>
        </Link>

        <Link
          href={href('/forum')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-all hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#fdf1ee] text-[var(--site-primary)]">
            <ChatBubbleLeftRightIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
            Builders Community
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--site-muted)]">
            Share build logs, first-start videos, or ask timing and tuning questions.
          </p>
        </Link>

        <Link
          href={href('/account/profile')}
          className="group rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-all hover:border-[var(--site-primary)]/60"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#f1f6fa] text-sky-700">
            <Cog6ToothIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
            {profileIncomplete ? 'Save Shipping Address' : 'Profile & Security'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--site-muted)]">
            {profileIncomplete
              ? 'Save your default shipping address for faster checkout on your next build.'
              : 'Manage your contact info, saved address, email preferences, and password.'}
          </p>
        </Link>
      </div>
    </AccountShell>
  );
}
