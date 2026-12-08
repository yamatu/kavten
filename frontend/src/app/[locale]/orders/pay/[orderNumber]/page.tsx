'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import {
  CheckCircleIcon,
  CreditCardIcon,
  TruckIcon,
  ShieldCheckIcon,
  ClipboardDocumentIcon,
  BookOpenIcon,
  ExclamationTriangleIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import PayPalCheckout from '@/components/checkout/PayPalCheckout';
import { apiClient } from '@/lib/api';
import { OrderService } from '@/services/order.service';
import { formatCurrency, getDefaultProductImageWithSku, getProductImageUrl } from '@/lib/utils';
import type { Order } from '@/types';
import { trackAnalyticsEvent } from '@/lib/analytics-tracker';

interface PayOrderItem {
  id: number;
  product_id: number;
  variant_name?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  product?: {
    id: number;
    name: string;
    slug?: string;
    sku?: string;
    image_urls?: string;
    images?: Array<{ url: string; is_primary?: boolean }>;
  };
}

interface PayOrderSummary {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  status: string;
  payment_status: string;
  shipping_country?: string;
  shipping_address?: string;
  shipping_carrier?: string;
  shipping_quote_note?: string;
  subtotal_amount: number;
  discount_amount: number;
  coupon_code?: string;
  shipping_fee: number;
  total_amount: number;
  currency: string;
  items?: PayOrderItem[];
}

function OrderPayPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawOrderNo = decodeURIComponent(String(params?.orderNumber || '')).trim();

  const [order, setOrder] = useState<PayOrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [capturingReturn, setCapturingReturn] = useState(false);
  const [justPaid, setJustPaid] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!rawOrderNo) {
      setError('Invalid order link.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const res = await apiClient.get<{ success: boolean; data?: PayOrderSummary; message?: string }>(
        `/orders/track/${encodeURIComponent(rawOrderNo)}`,
        { silentStatuses: [404] },
      );
      if (res.data?.success && res.data?.data) {
        setOrder(res.data.data);
      } else {
        setError(res.data?.message || 'Order not found.');
      }
    } catch {
      setError('We could not find an order matching this payment link.');
    } finally {
      setLoading(false);
    }
  }, [rawOrderNo]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  // Handle PayPal redirect fallback (?paypal_return=1&token=PAYPAL_ORDER_ID or ?paypal_cancel=1)
  useEffect(() => {
    if (!order || order.payment_status === 'paid') return;
    if (searchParams.get('paypal_cancel') === '1') {
      toast('Payment was cancelled — you can complete payment below anytime.');
      return;
    }
    const isReturn = searchParams.get('paypal_return') === '1';
    const paypalToken = searchParams.get('token');
    if (isReturn && paypalToken && !capturingReturn && order.id > 0) {
      setCapturingReturn(true);
      void OrderService.capturePayPalOrder(order.id, paypalToken)
        .then(() => {
          setJustPaid(true);
          trackAnalyticsEvent('purchase', {
            props: {
              order_number: order.order_number || '',
              currency: order.currency || 'USD',
            },
            value: Number(order.total_amount) || 0,
          });
          toast.success('Payment confirmed! Thank you for your order.');
          void loadOrder();
        })
        .catch(() => {
          toast.error('Could not finalize PayPal return automatically. Please click the payment button below.');
        })
        .finally(() => setCapturingReturn(false));
    }
  }, [order, searchParams, capturingReturn, loadOrder]);

  const handlePaymentSuccess = (paidOrder: Order) => {
    setJustPaid(true);
    trackAnalyticsEvent('purchase', {
      props: {
        order_number: paidOrder?.order_number || order?.order_number || '',
        currency: paidOrder?.currency || order?.currency || 'USD',
      },
      value: Number(paidOrder?.total_amount ?? order?.total_amount) || 0,
    });
    toast.success('Payment confirmed! Your confirmation email & manuals are on the way.');
    void loadOrder();
  };

  const copyOrderNo = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.order_number);
      toast.success('Order number copied');
    } catch {
      // ignore
    }
  };

  const getItemImg = (it: PayOrderItem) => {
    if (it.product?.images?.length) {
      const primary = it.product.images.find((im) => im.is_primary) || it.product.images[0];
      if (primary?.url) return getProductImageUrl(primary.url);
    }
    if (it.product?.image_urls) {
      try {
        const parsed = JSON.parse(it.product.image_urls);
        if (Array.isArray(parsed) && parsed[0]) return getProductImageUrl(parsed[0]);
      } catch {
        // ignore
      }
    }
    return getDefaultProductImageWithSku(it.product?.sku);
  };

  const payStatusLower = String(order?.payment_status || '').toLowerCase();
  const isRefunded = payStatusLower === 'refunded';
  const isCancelled = order?.status === 'cancelled' || isRefunded;
  const isPaid =
    justPaid ||
    (!isCancelled && ['paid', 'partially_refunded', 'refund_pending'].includes(payStatusLower));

  return (
    <Layout>
      <div className="site-page-shell min-h-screen py-8 sm:py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          {loading ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#e5d9c6] border-t-[var(--site-primary)]" />
              <p className="text-xs font-semibold text-slate-600">Loading your order payment summary...</p>
            </div>
          ) : error || !order ? (
            <div className="site-panel mx-auto max-w-md p-8 text-center space-y-4">
              <ExclamationTriangleIcon className="mx-auto h-12 w-12 text-amber-500" />
              <h1 className="text-xl font-extrabold text-slate-950">Order Not Found</h1>
              <p className="text-sm text-slate-600">{error || 'Please check your order number and try again.'}</p>
              <Link
                href="/track-order"
                className="inline-flex items-center justify-center rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-6 py-2.5 text-sm font-extrabold text-white"
              >
                Look Up Order →
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Heading */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="site-chip">
                    {isPaid ? 'Payment Confirmed' : isCancelled ? 'Order Cancelled' : 'Secure Order Payment'}
                  </span>
                  <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                    {isPaid
                      ? `Thank you — Order #${order.order_number} is Paid!`
                      : isCancelled
                      ? `Order #${order.order_number} Was Cancelled`
                      : `Complete Payment for Order #${order.order_number}`}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span>Recipient: <strong className="text-slate-900">{order.customer_name}</strong></span>
                    {order.shipping_address && (
                      <span>· Ship to: <strong className="text-slate-900">{order.shipping_address}</strong></span>
                    )}
                    <button
                      type="button"
                      onClick={copyOrderNo}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono font-bold text-slate-700 hover:border-slate-400"
                    >
                      <ClipboardDocumentIcon className="h-3.5 w-3.5" />
                      Copy #
                    </button>
                  </div>
                </div>
                <Link
                  href={`/orders/track/${encodeURIComponent(order.order_number)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-slate-900"
                >
                  Track Order Status →
                </Link>
              </div>

              {/* Updated Shipping Quote / DHL Notice */}
              {!isPaid && !isCancelled && (order.shipping_fee > 0 || order.shipping_quote_note) && (
                <div className="rounded-2xl border-2 border-[#1f1b18] bg-[#fffbeb] p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-950">
                      <TruckIcon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                        Updated Shipping Quote Applied
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-950">
                        {order.shipping_carrier || 'Express Shipping'} ·{' '}
                        <span className="text-[var(--site-primary)]">
                          {order.shipping_fee > 0 ? formatCurrency(order.shipping_fee) : 'FREE ($0.00)'}
                        </span>
                      </p>
                      {order.shipping_quote_note && (
                        <p className="mt-1 text-xs text-amber-950/90 leading-relaxed">
                          Workshop note: {order.shipping_quote_note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-bold uppercase text-amber-900/80">Updated Total</p>
                    <p className="text-2xl font-extrabold text-[var(--site-primary)] tabular-nums">
                      {formatCurrency(order.total_amount)}
                    </p>
                  </div>
                </div>
              )}

              {/* Main 2-Column Content */}
              <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
                {/* Left: Payment Box or Paid Receipt */}
                <div className="lg:col-span-7 min-w-0">
                  {isPaid ? (
                    <div className="site-panel p-6 sm:p-8 text-center space-y-5">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircleIcon className="h-10 w-10" />
                      </div>
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-950">Payment Received</h2>
                        <p className="mt-1.5 text-sm text-slate-600">
                          We have confirmed your payment of{' '}
                          <strong className="text-slate-950">{formatCurrency(order.total_amount)}</strong>.
                          Your confirmation email and PDF manuals have been sent to your inbox.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <Link
                          href={`/orders/track/${encodeURIComponent(order.order_number)}`}
                          className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-6 py-2.5 text-sm font-extrabold text-white"
                        >
                          <TruckIcon className="h-4 w-4" />
                          Track Shipment Progress →
                        </Link>
                        <Link
                          href="/manuals"
                          className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)] bg-white px-5 py-2.5 text-sm font-extrabold text-slate-900 hover:bg-[#faf5ec]"
                        >
                          <BookOpenIcon className="h-4 w-4" />
                          PDF Manuals Library
                        </Link>
                      </div>
                    </div>
                  ) : isCancelled ? (
                    <div className="site-panel p-6 sm:p-8 text-center space-y-4">
                      <h2 className="text-lg font-extrabold text-slate-900">This order has been cancelled</h2>
                      <p className="text-sm text-slate-600">
                        If you still want these items or need help placing a new order, contact{' '}
                        <a href="mailto:service@kavten.com" className="font-bold text-blue-700 hover:underline">
                          service@kavten.com
                        </a>.
                      </p>
                      <Link
                        href="/products"
                        className="inline-flex items-center justify-center rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-6 py-2.5 text-sm font-extrabold text-white"
                      >
                        Browse Model Engines →
                      </Link>
                    </div>
                  ) : (
                    <div className="site-panel p-6 sm:p-7 space-y-5 min-w-0 overflow-hidden">
                      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                          <CreditCardIcon className="h-5 w-5" />
                        </span>
                        <div>
                          <h2 className="text-lg font-extrabold text-slate-950">Pay with PayPal or Credit / Debit Card</h2>
                          <p className="text-xs text-slate-500">
                            Verified server-side total · Instant order confirmation
                          </p>
                        </div>
                      </div>

                      {capturingReturn ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-slate-700">
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[var(--site-primary)]" />
                          Confirming your PayPal payment...
                        </div>
                      ) : (
                        <PayPalCheckout
                          orderId={order.id}
                          orderNumber={order.order_number}
                          amount={order.total_amount}
                          currency={order.currency || 'USD'}
                          onSuccess={handlePaymentSuccess}
                          onError={() => toast.error('Payment failed. Please try again or contact service@kavten.com.')}
                        />
                      )}

                      <div className="rounded-xl border border-[#e6dccd] bg-[#faf7f2] p-3.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <EnvelopeIcon className="h-4 w-4 text-blue-700" />
                          Questions about this quote? Email{' '}
                          <a href="mailto:service@kavten.com" className="font-bold text-blue-700 hover:underline">
                            service@kavten.com
                          </a>
                        </span>
                        <a
                          href={`https://wa.me/8619306210855?text=${encodeURIComponent(`Hi Kavten, I have a question about payment/shipping for order ${order.order_number}.`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-emerald-700 hover:underline"
                        >
                          WhatsApp Support →
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Itemized Order Summary */}
                <div className="lg:col-span-5 min-w-0">
                  <div className="site-panel p-5 sm:p-6 min-w-0 overflow-hidden space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h3 className="text-base font-extrabold text-slate-950">Order Summary</h3>
                      <span className="rounded-full bg-[#faf5ec] border border-[#e5d9c6] px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {(order.items || []).length} {(order.items || []).length === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(order.items || []).map((it) => (
                        <div key={it.id} className="flex items-start gap-3 py-3 first:pt-0">
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#e5d9c6] bg-[#faf5ec]">
                            <Image
                              src={getItemImg(it)}
                              alt={it.product?.name || 'Item'}
                              fill
                              sizes="56px"
                              className="object-contain p-1"
                              unoptimized
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-bold text-slate-900 leading-snug">
                              {it.product?.name || `Product #${it.product_id}`}
                            </p>
                            {it.variant_name && (
                              <p className="mt-0.5 text-[11px] text-slate-500">{it.variant_name}</p>
                            )}
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {formatCurrency(it.unit_price)} × {it.quantity}
                            </p>
                          </div>
                          <div className="shrink-0 text-right text-sm font-extrabold text-slate-950 tabular-nums">
                            {formatCurrency(it.total_price)}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Subtotal</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatCurrency(order.subtotal_amount)}
                        </span>
                      </div>
                      {order.discount_amount > 0 && (
                        <div className="flex items-center justify-between text-emerald-700">
                          <span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                          <span className="font-bold tabular-nums">-{formatCurrency(order.discount_amount)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <TruckIcon className="h-4 w-4 text-slate-400" />
                          <span>{order.shipping_carrier || 'Standard Shipping'}</span>
                        </span>
                        {order.shipping_fee > 0 ? (
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrency(order.shipping_fee)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-extrabold text-emerald-700">
                            FREE
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                        <span className="text-sm font-extrabold text-slate-950">
                          Total ({order.currency || 'USD'})
                        </span>
                        <span className="text-xl font-extrabold text-[var(--site-primary)] tabular-nums">
                          {formatCurrency(order.total_amount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <ShieldCheckIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>PayPal Buyer Protection · Bench QC checked before dispatch</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

export default function OrderPayPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#faf5ec]" />}>
      <OrderPayPageInner />
    </Suspense>
  );
}
