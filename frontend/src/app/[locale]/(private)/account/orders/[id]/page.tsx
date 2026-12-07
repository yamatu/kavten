'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import {
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  CreditCardIcon,
  DocumentTextIcon,
  LifebuoyIcon,
  StarIcon,
  TruckIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import AccountShell, {
  formatOrderStatusBadge,
  formatPaymentStatusBadge,
} from '@/components/account/AccountShell';
import PayPalCheckout from '@/components/checkout/PayPalCheckout';
import { CustomerService } from '@/services/customer.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { getErrorMessage } from '@/lib/errors';
import type { Order } from '@/types';
import { cn, formatCurrency, getDefaultProductImageWithSku, getProductImageUrl, productPathSegment } from '@/lib/utils';

const PROGRESS_STEPS = [
  { key: 'pending', label: 'Placed', caption: 'Order received', desc: 'Your order has been created and is awaiting payment confirmation.' },
  { key: 'confirmed', label: 'Confirmed', caption: 'Payment locked', desc: 'Payment confirmed — your engine kit is reserved and queued for workshop inspection.' },
  { key: 'processing', label: 'Bench QC & Pack', caption: 'Inspect & pack', desc: 'Technicians are completing quality inspection and protective foam export packing.' },
  { key: 'shipped', label: 'Shipped', caption: 'In transit', desc: 'Handed to the carrier — track live parcel milestones using your tracking number.' },
  { key: 'delivered', label: 'Delivered', caption: 'At your door', desc: 'Delivered! Reach service@kavten.com anytime for setup or first-start support.' },
];

export default function OrderDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { href } = usePublicI18n();
  const orderId = params?.id as string;
  const { isAuthenticated } = useCustomer();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPayPal, setShowPayPal] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      setLoading(true);
      const data = await CustomerService.getOrderDetails(parseInt(orderId, 10));
      setOrder(data);
    } catch (error) {
      console.error('Failed to load order:', error);
      toast.error('Order not found');
      router.push(href('/account/orders'));
    } finally {
      setLoading(false);
    }
  }, [href, orderId, router]);

  useEffect(() => {
    if (!isAuthenticated || !orderId) return;
    void loadOrder();
  }, [isAuthenticated, orderId, loadOrder]);

  const handleCancelOrder = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      const updated = await CustomerService.cancelOrder(order.id);
      setOrder((prev) => (prev ? { ...prev, status: updated.status } : updated));
      setConfirmCancel(false);
      setShowPayPal(false);
      toast.success('Order cancelled');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to cancel order'));
    } finally {
      setCancelling(false);
    }
  };

  const handlePaymentSuccess = (paidOrder: Order) => {
    setOrder((prev) => ({ ...(prev || paidOrder), ...paidOrder }));
    setShowPayPal(false);
    toast.success('Payment received! Your order is confirmed.');
  };

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    toast.success(`${label} copied`);
  };

  if (loading || !order) {
    return (
      <AccountShell active="orders">
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-[16px] border border-[#e5d9c6] bg-white" />
          <div className="h-64 animate-pulse rounded-[16px] border border-[#e5d9c6] bg-white" />
        </div>
      </AccountShell>
    );
  }

  const st = formatOrderStatusBadge(order.status);
  const pm = formatPaymentStatusBadge(order.payment_status);
  const isCancelled = order.status === 'cancelled';
  const canPayOrCancel = order.status === 'pending' && order.payment_status === 'pending';
  const currentStepIndex = Math.max(
    0,
    PROGRESS_STEPS.findIndex((step) => step.key === String(order.status || 'pending').toLowerCase()),
  );
  const canReview =
    order.status !== 'cancelled' &&
    order.payment_status !== 'refunded' &&
    (['paid', 'partially_refunded', 'refund_pending'].includes(order.payment_status) ||
      ['shipped', 'delivered'].includes(order.status));
  const manuals = order.manuals || [];
  const shippingFee = Number(order.shipping_fee || 0);
  const refundedAmount = Number(order.refunded_amount || 0);

  return (
    <AccountShell active="orders">
      {/* Back + Order Header */}
      <div className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
        <Link
          href={href('/account/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--site-muted)] hover:text-[var(--site-primary)]"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to My Orders</span>
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                Order #{order.order_number}
              </h2>
              <button
                type="button"
                onClick={() => copyText(order.order_number, 'Order number')}
                aria-label="Copy order number"
                className="rounded-lg border border-[#e5d9c6] p-1 text-[var(--site-muted)] hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]"
              >
                <ClipboardDocumentIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--site-muted)] sm:text-sm">
              Placed on{' '}
              {new Date(order.created_at).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${st.cls}`}>
              {st.label}
            </span>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${pm.cls}`}>
              {pm.label}
            </span>
          </div>
        </div>

        {/* Visual Order Progress Stepper — Connected Rail + Clear Color-Coded Current Stage */}
        {isCancelled ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-2 border-rose-200 bg-rose-50/90 px-4 py-3.5 text-rose-900">
            <div className="flex items-center gap-2.5">
              <XCircleIcon className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              <div>
                <p className="text-xs font-extrabold">Order Cancelled</p>
                <p className="text-[11px] text-rose-800/90">
                  {refundedAmount > 0
                    ? `Refunded ${formatCurrency(refundedAmount)} to your original payment method.`
                    : 'This order was cancelled and will not be shipped.'}
                </p>
              </div>
            </div>
            <Link
              href={href('/products')}
              className="rounded-full border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              Shop Again →
            </Link>
          </div>
        ) : (
          <div className="mt-5 border-t border-[#f1e8d9] pt-5 space-y-4">
            {/* Stage Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e7dcc9] bg-[#fbf7f0] px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white',
                      currentStepIndex === PROGRESS_STEPS.length - 1 ? 'bg-emerald-600' : 'bg-[var(--site-primary)]',
                    )}
                  >
                    Step {currentStepIndex + 1} of {PROGRESS_STEPS.length} · {PROGRESS_STEPS[currentStepIndex]?.label}
                  </span>
                  <span className="text-[11px] font-bold text-[var(--site-muted)]">
                    {Math.round(((currentStepIndex + 1) / PROGRESS_STEPS.length) * 100)}% complete
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                  {PROGRESS_STEPS[currentStepIndex]?.desc}
                </p>
              </div>
              {order.tracking_number ? (
                <Link
                  href={href(`/orders/track/${encodeURIComponent(order.order_number)}`)}
                  className="shrink-0 rounded-full border border-[#1f1b18] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#1f1b18] hover:bg-[#1f1b18] hover:text-white transition-colors"
                >
                  Live Tracking →
                </Link>
              ) : null}
            </div>

            {/* Desktop Connected Horizontal Rail */}
            <div className="hidden sm:block relative px-2 pt-1 pb-1">
              <div className="absolute left-[10%] right-[10%] top-[18px] h-1.5 rounded-full bg-[#ebe1cf]" />
              <div
                className="absolute left-[10%] top-[18px] h-1.5 rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${(currentStepIndex / (PROGRESS_STEPS.length - 1)) * 80}%` }}
              />
              <ol className="relative grid grid-cols-5 gap-2">
                {PROGRESS_STEPS.map((step, idx) => {
                  const isPast = idx < currentStepIndex;
                  const isCurrent = idx === currentStepIndex;
                  const isFinalDelivered = isCurrent && idx === PROGRESS_STEPS.length - 1;
                  return (
                    <li key={step.key} className="flex flex-col items-center text-center">
                      <span
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-black transition-all',
                          isPast || isFinalDelivered
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                            : isCurrent
                            ? 'border-[#1f1b18] bg-[var(--site-primary)] text-white ring-4 ring-red-100 shadow-sm'
                            : 'border-[#dfd2be] bg-[#faf5ec] text-[#9b8f80]',
                        )}
                      >
                        {isPast || isFinalDelivered ? (
                          <CheckCircleIcon className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span
                        className={cn(
                          'mt-2 text-xs font-extrabold leading-tight',
                          isFinalDelivered
                            ? 'text-emerald-700'
                            : isCurrent
                            ? 'text-[var(--site-primary)]'
                            : isPast
                            ? 'text-[var(--site-ink)]'
                            : 'text-[#9b8f80]',
                        )}
                      >
                        {step.label}
                      </span>
                      <span className="mt-0.5 text-[10px] font-medium text-[var(--site-muted)]">
                        {isCurrent && !isFinalDelivered ? 'Current stage' : step.caption}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Mobile Connected Vertical Timeline */}
            <ol className="sm:hidden space-y-0 pl-1">
              {PROGRESS_STEPS.map((step, idx) => {
                const isPast = idx < currentStepIndex;
                const isCurrent = idx === currentStepIndex;
                const isFinalDelivered = isCurrent && idx === PROGRESS_STEPS.length - 1;
                const isLast = idx === PROGRESS_STEPS.length - 1;
                return (
                  <li key={step.key} className="relative flex items-start gap-3 pb-4 last:pb-0">
                    {!isLast ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute left-[13px] top-7 bottom-0 w-0.5',
                          isPast ? 'bg-emerald-500' : 'bg-[#e6dac6]',
                        )}
                      />
                    ) : null}
                    <span
                      className={cn(
                        'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-black',
                        isPast || isFinalDelivered
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : isCurrent
                          ? 'border-[#1f1b18] bg-[var(--site-primary)] text-white ring-4 ring-red-100'
                          : 'border-[#dfd2be] bg-[#faf5ec] text-[#9b8f80]',
                      )}
                    >
                      {isPast || isFinalDelivered ? <CheckCircleIcon className="h-4 w-4" /> : idx + 1}
                    </span>
                    <div className="pt-0.5">
                      <p
                        className={cn(
                          'text-xs font-extrabold',
                          isFinalDelivered
                            ? 'text-emerald-700'
                            : isCurrent
                            ? 'text-[var(--site-primary)]'
                            : isPast
                            ? 'text-[var(--site-ink)]'
                            : 'text-[#9b8f80]',
                        )}
                      >
                        {step.label}
                        {isCurrent && !isFinalDelivered ? (
                          <span className="ml-2 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-[var(--site-primary)]">
                            Current
                          </span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-[var(--site-muted)]">{step.caption}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {/* Unpaid Pending Order Action Card (Resume PayPal or Safely Cancel) */}
      {canPayOrCancel ? (
        <div className="rounded-[16px] border border-amber-200 bg-[#fffaf0] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-amber-950">Payment Pending</h3>
              <p className="mt-0.5 text-xs text-amber-900/80">
                Complete payment with PayPal or Credit / Debit Card to confirm your order, or cancel if you no longer need it.
              </p>
              {(order as any).shipping_quote_note ? (
                <p className="mt-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-950">
                  Updated Shipping Quote ({order.shipping_carrier || 'Express'} · {shippingFee > 0 ? formatCurrency(shippingFee) : 'FREE'}): {(order as any).shipping_quote_note}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPayPal((v) => !v);
                  setConfirmCancel(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--site-primary-strong)]"
              >
                <CreditCardIcon className="h-4 w-4" aria-hidden="true" />
                <span>{showPayPal ? 'Hide PayPal' : 'Pay Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCancel((v) => !v);
                  setShowPayPal(false);
                }}
                className="rounded-[11px] border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-rose-400 hover:text-rose-700"
              >
                Cancel Order
              </button>
            </div>
          </div>

          {confirmCancel ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-rose-200 bg-white p-3.5">
              <p className="text-xs font-semibold text-rose-800">
                Cancel unpaid order #{order.order_number}? This action cannot be undone.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="rounded-[9px] border border-[#dfd2be] px-3 py-1.5 text-xs font-bold text-[var(--site-ink)]"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancelOrder()}
                  className="rounded-[9px] bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          ) : null}

          {showPayPal ? (
            <div className="mt-4 rounded-[12px] border border-[#e5d9c6] bg-white p-4">
              <PayPalCheckout
                orderId={order.id}
                orderNumber={order.order_number}
                amount={order.total_amount}
                currency={order.currency || 'USD'}
                onSuccess={handlePaymentSuccess}
                onError={() => toast.error('Payment was not completed. Please try again.')}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Matched Official PDF Manuals */}
      {manuals.length > 0 ? (
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
          <div className="flex items-center justify-between border-b border-[#f1e8d9] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#fdf1ee] text-[var(--site-primary)]">
                <DocumentTextIcon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-[var(--site-ink)]">
                  Official PDF Manuals &amp; Wiring Diagrams
                </h3>
                <p className="text-xs text-[var(--site-muted)]">
                  Matched to the models in this order
                </p>
              </div>
            </div>
          </div>
          <ul className="divide-y divide-[#f1e8d9] px-5">
            {manuals.map((m) => (
              <li key={m.id} className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    href={href(`/manuals/${m.slug}`)}
                    className="block truncate text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)] hover:underline"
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
                    <span>View PDF</span>
                  </a>
                  <a
                    href={m.download_url}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-[#dfd2be] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                  >
                    <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:items-start">
        {/* Order Items & Complete Totals */}
        <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
          <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">Order Items</h3>
          <div className="mt-4 divide-y divide-[#f1e8d9]">
            {(order.items || []).map((item) => {
              const sku = item.product?.sku;
              const img = item.product
                ? getProductImageUrl(
                    item.product.image_urls || item.product.images || [],
                    getDefaultProductImageWithSku(sku),
                  )
                : '';
              const productHref = item.product ? href(`/products/${productPathSegment(item.product)}`) : '';

              return (
                <div key={item.id} className="flex items-start gap-3.5 py-4 first:pt-0">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[10px] border border-[#e7dcc9] bg-[#faf5ec] sm:h-20 sm:w-20">
                    {img ? (
                      <Image
                        src={img}
                        alt={item.product?.name || 'Product'}
                        fill
                        sizes="80px"
                        className="object-contain p-1.5"
                        unoptimized={String(img).startsWith('/uploads/')}
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    {productHref ? (
                      <Link
                        href={productHref}
                        className="text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)] hover:underline"
                      >
                        {item.product?.name || 'Product'}
                      </Link>
                    ) : (
                      <p className="text-sm font-bold text-[var(--site-ink)]">
                        {item.product?.name || `Product #${item.product_id}`}
                      </p>
                    )}
                    {item.variant_name ? (
                      <p className="mt-0.5 text-xs font-semibold text-[var(--site-primary)]">{item.variant_name}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-[var(--site-muted)]">
                      {sku ? `SKU: ${sku} · ` : ''}Qty: {item.quantity} × {formatCurrency(item.unit_price)}
                    </p>
                    {canReview && productHref ? (
                      <Link
                        href={`${productHref}#reviews`}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)] hover:underline"
                      >
                        <StarIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Write a verified review</span>
                      </Link>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-extrabold text-[var(--site-ink)]">
                      {formatCurrency(item.total_price)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Complete Financial Summary (includes Shipping Fee & Refunded!) */}
          <dl className="mt-4 space-y-2 border-t border-[#f1e8d9] pt-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-[var(--site-muted)]">Subtotal</dt>
              <dd className="font-mono font-semibold text-[var(--site-ink)]">
                {formatCurrency(order.subtotal_amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[var(--site-muted)]">Shipping</dt>
              <dd className="font-mono font-semibold text-[var(--site-ink)]">
                {shippingFee > 0 ? (
                  <span>{formatCurrency(shippingFee)}</span>
                ) : (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                    FREE
                  </span>
                )}
              </dd>
            </div>
            {order.discount_amount > 0 ? (
              <div className="flex items-center justify-between">
                <dt className="text-[var(--site-muted)]">
                  Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}
                </dt>
                <dd className="font-mono font-semibold text-emerald-700">
                  -{formatCurrency(order.discount_amount)}
                </dd>
              </div>
            ) : null}
            {refundedAmount > 0 ? (
              <div className="flex items-center justify-between">
                <dt className="text-[var(--site-muted)]">Refunded</dt>
                <dd className="font-mono font-semibold text-rose-700">
                  -{formatCurrency(refundedAmount)}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-[#e8decb] pt-3 text-base">
              <dt className="font-extrabold text-[var(--site-ink)]">Total</dt>
              <dd className="kv-display text-lg font-extrabold text-[var(--site-ink)]">
                {formatCurrency(order.total_amount)} {order.currency || 'USD'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Shipping, Tracking & Support Column */}
        <div className="space-y-5">
          {/* Tracking Card */}
          {(order.tracking_number || order.shipping_carrier) ? (
            <section className="rounded-[16px] border border-sky-200 bg-sky-50/70 p-5">
              <div className="flex items-center gap-2 text-sky-900">
                <TruckIcon className="h-5 w-5" aria-hidden="true" />
                <h3 className="text-sm font-extrabold">Shipment Tracking</h3>
              </div>
              {order.shipping_carrier ? (
                <p className="mt-2 text-xs font-semibold text-sky-900/80">
                  Carrier: <span className="font-bold text-sky-950">{order.shipping_carrier}</span>
                </p>
              ) : null}
              {order.tracking_number ? (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-[10px] border border-sky-200 bg-white px-3 py-2">
                  <span className="break-all font-mono text-xs font-bold text-[var(--site-ink)]">
                    {order.tracking_number}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(order.tracking_number!, 'Tracking number')}
                    className="shrink-0 rounded-md px-2 py-1 text-xs font-extrabold text-sky-800 hover:bg-sky-50"
                  >
                    Copy
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Shipping Address & Customer */}
          <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
            <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">Shipping &amp; Contact</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--site-muted)]">Recipient</dt>
                <dd className="mt-0.5 font-semibold text-[var(--site-ink)]">{order.customer_name}</dd>
                <dd className="text-xs text-[var(--site-muted)]">{order.customer_email}</dd>
                {order.customer_phone ? (
                  <dd className="text-xs text-[var(--site-muted)]">{order.customer_phone}</dd>
                ) : null}
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--site-muted)]">Shipping Address</dt>
                <dd className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-[var(--site-ink)]/90 sm:text-sm">
                  {order.shipping_address}
                </dd>
              </div>
              {order.payment_method ? (
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--site-muted)]">Payment Method</dt>
                  <dd className="mt-0.5 text-xs font-semibold capitalize text-[var(--site-ink)]">
                    {order.payment_method}
                  </dd>
                </div>
              ) : null}
              {order.notes ? (
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--site-muted)]">Order Notes</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-xs text-[var(--site-muted)]">{order.notes}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {/* Fixed Support Link (passes order number to real Ticket Desk!) */}
          <section className="rounded-[16px] border border-[#e5d9c6] bg-[#fdfaf5] p-5">
            <div className="flex items-center gap-2 text-[var(--site-ink)]">
              <LifebuoyIcon className="h-5 w-5 text-[var(--site-primary)]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold">Need help with this order?</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--site-muted)]">
              Open a support ticket linked directly to #{order.order_number} and our team will assist with shipping, parts, or setup.
            </p>
            <Link
              href={href(`/account/tickets?order=${encodeURIComponent(order.order_number)}`)}
              className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[11px] bg-[var(--site-ink)] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[var(--site-primary)]"
            >
              <span>Contact Support About This Order</span>
            </Link>
          </section>
        </div>
      </div>
    </AccountShell>
  );
}
