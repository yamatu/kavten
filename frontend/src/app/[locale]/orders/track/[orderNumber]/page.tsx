'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  EnvelopeIcon,
  InformationCircleIcon,
  PhoneIcon,
  TruckIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { OrderService } from '@/services/order.service';
import type { Order } from '@/types';
import { getDefaultProductImageWithSku, getProductImageUrl } from '@/lib/utils';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { getLocaleConfig } from '@/lib/i18n/config';

type PublicTrackedOrder = Order & {
  tracking_url?: string;
  shipping_country?: string;
};

const ORDER_STATUS_BADGE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-900 border-amber-300',
  confirmed: 'bg-blue-100 text-blue-900 border-blue-300',
  processing: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  shipped: 'bg-sky-100 text-sky-900 border-sky-300',
  delivered: 'bg-green-100 text-green-900 border-green-300',
  cancelled: 'bg-red-100 text-red-900 border-red-300',
};

const PAYMENT_STATUS_TEXT: Record<string, string> = {
  paid: 'text-green-700',
  pending: 'text-amber-700',
  failed: 'text-red-700',
  refunded: 'text-slate-600',
  partially_refunded: 'text-amber-700',
};

export default function OrderTrackingPage() {
  const params = useParams();
  const orderNumber = decodeURIComponent(String(params.orderNumber || ''));
  const { locale, t, href } = usePublicI18n();

  const [order, setOrder] = useState<PublicTrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOrder = useCallback(
    async (orderNum: string) => {
      try {
        setLoading(true);
        setError(null);
        const orderData = (await OrderService.getOrderByNumber(orderNum)) as PublicTrackedOrder;
        setOrder(orderData);
      } catch {
        setError('We could not find an order matching that Order Number or Tracking Number.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (orderNumber) void fetchOrder(orderNumber);
  }, [fetchOrder, orderNumber]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <ClockIcon className="h-4 w-4" />;
      case 'confirmed':
      case 'delivered':
        return <CheckCircleIcon className="h-4 w-4" />;
      case 'shipped':
        return <TruckIcon className="h-4 w-4" />;
      case 'cancelled':
        return <XCircleIcon className="h-4 w-4" />;
      default:
        return <InformationCircleIcon className="h-4 w-4" />;
    }
  };

  const getStatusSteps = (currentStatus: string) => {
    const steps = [
      { id: 'pending', label: 'Order Placed' },
      { id: 'confirmed', label: 'Confirmed' },
      { id: 'processing', label: 'QC & Packing' },
      { id: 'shipped', label: 'Shipped' },
      { id: 'delivered', label: 'Delivered' },
    ];
    const orderIdx = steps.findIndex((s) => s.id === currentStatus);
    return steps.map((step, index) => ({
      ...step,
      completed: orderIdx >= 0 && index <= orderIdx,
      current: index === orderIdx,
    }));
  };

  const copyTracking = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      toast.success('Tracking number copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen bg-[var(--site-cream)] py-16">
          <div className="mx-auto max-w-3xl px-4 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[var(--site-primary)] border-t-transparent" />
            <p className="mt-3 text-sm font-semibold text-slate-600">Looking up your order…</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error || !order) {
    return (
      <Layout>
        <div className="min-h-screen bg-[var(--site-cream)] py-12 sm:py-16">
          <div className="mx-auto max-w-xl px-4">
            <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-6 text-center shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-10">
              <XCircleIcon className="mx-auto h-12 w-12 text-[var(--site-primary)]" />
              <h1 className="kv-display mt-3 text-2xl font-extrabold text-[var(--site-ink)]">
                Order Not Found
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {error || 'Please double-check your Order Number or Tracking Number and try again.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href={href('/track-order')} className="kv-btn kv-btn-red kv-btn-sm">
                  Try Another Number
                </Link>
                {orderNumber && (
                  <a
                    href={`https://t.17track.net/en#nums=${encodeURIComponent(orderNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="site-secondary-action inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                  >
                    Check on 17TRACK
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
              <p className="mt-5 text-xs text-slate-500">
                Need assistance? Email{' '}
                <a href="mailto:sales@kavten.com" className="font-bold text-[var(--site-primary)] underline">
                  sales@kavten.com
                </a>{' '}
                or WhatsApp{' '}
                <a
                  href="https://wa.me/8619306210855"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[var(--site-primary)] underline"
                >
                  +86 193 0621 0855
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const statusSteps = getStatusSteps(order.status);
  const trackingUrl =
    order.tracking_url ||
    (order.tracking_number
      ? `https://t.17track.net/en#nums=${encodeURIComponent(order.tracking_number)}`
      : '');
  const badgeClass =
    ORDER_STATUS_BADGE[order.status] || 'bg-slate-100 text-slate-800 border-slate-300';

  return (
    <Layout>
      <div className="min-h-screen bg-[var(--site-cream)] py-8 sm:py-12">
        <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div>
            <Link
              href={href('/track-order')}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[var(--site-primary)] sm:text-sm"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Track another order
            </Link>

            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[4px_4px_0_rgba(31,27,24,0.08)] sm:p-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Order Number
                </p>
                <h1 className="kv-display mt-0.5 break-all text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl">
                  {order.order_number}
                </h1>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Placed on{' '}
                  {new Date(order.created_at).toLocaleDateString(getLocaleConfig(locale).hreflang, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide ${badgeClass}`}
              >
                {getStatusIcon(order.status)}
                {t(`status.${order.status}`) || order.status}
              </span>
            </div>
          </div>

          {/* Tracking Banner (when tracking number exists) */}
          {order.tracking_number && (
            <div className="flex flex-col gap-4 rounded-2xl border-2 border-[var(--site-ink)] bg-[#fffaf0] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                  Parcel Tracking Ready
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {order.shipping_carrier && (
                    <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-slate-700 ring-1 ring-[#dfd3c0]">
                      {order.shipping_carrier}
                    </span>
                  )}
                  <span className="break-all font-mono text-base font-extrabold text-[var(--site-ink)]">
                    {order.tracking_number}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyTracking(order.tracking_number || '')}
                  className="site-secondary-action inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
                >
                  <ClipboardDocumentIcon className="h-4 w-4" />
                  Copy #
                </button>
                {trackingUrl && (
                  <a
                    href={trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kv-btn kv-btn-red kv-btn-sm inline-flex items-center gap-1.5"
                  >
                    Track Live on 17TRACK
                    <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Progress Stepper (Horizontal on desktop, Vertical on mobile) */}
          {order.status !== 'cancelled' && (
            <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 sm:p-6">
              <h2 className="mb-5 text-base font-extrabold text-[var(--site-ink)]">
                Shipment Progress
              </h2>
              <div className="grid gap-4 sm:grid-cols-5 sm:gap-2">
                {statusSteps.map((step, index) => (
                  <div
                    key={step.id}
                    className="flex items-center gap-3 sm:flex-col sm:text-center"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                        step.completed
                          ? 'bg-green-600 text-white'
                          : 'border-2 border-[#e3d7c3] bg-[var(--site-cream)] text-slate-500'
                      }`}
                    >
                      {step.completed ? <CheckCircleIcon className="h-5 w-5" /> : index + 1}
                    </div>
                    <div>
                      <p
                        className={`text-xs font-bold ${
                          step.completed ? 'text-slate-950' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </p>
                      {step.current && (
                        <p className="text-[11px] font-extrabold text-[var(--site-primary)]">
                          Current Stage
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Summary Grid */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-[#e3d7c3] bg-white p-5 sm:p-6">
              <h2 className="mb-4 text-base font-extrabold text-[var(--site-ink)]">Order Summary</h2>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Payment Status</span>
                  <span
                    className={`font-bold capitalize ${
                      PAYMENT_STATUS_TEXT[order.payment_status] || 'text-slate-800'
                    }`}
                  >
                    {order.payment_status}
                  </span>
                </div>
                {order.payment_method && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Payment Method</span>
                    <span className="font-semibold capitalize text-slate-900">
                      {order.payment_method}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span className="font-bold text-slate-900">Order Total</span>
                  <span className="text-lg font-extrabold text-[var(--site-ink)]">
                    ${order.total_amount.toFixed(2)} {order.currency || 'USD'}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#e3d7c3] bg-white p-5 sm:p-6">
              <h2 className="mb-4 text-base font-extrabold text-[var(--site-ink)]">
                Recipient Details
              </h2>
              <div className="space-y-2.5 text-sm">
                {order.customer_name && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Recipient</span>
                    <span className="font-semibold text-slate-900">{order.customer_name}</span>
                  </div>
                )}
                {order.customer_email && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Email</span>
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {order.customer_email}
                    </span>
                  </div>
                )}
                {order.shipping_address && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Destination</span>
                    <span className="text-right font-semibold text-slate-900">
                      {order.shipping_address}
                    </span>
                  </div>
                )}
                {order.shipped_at && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Dispatched</span>
                    <span className="font-semibold text-slate-900">
                      {new Date(order.shipped_at).toLocaleDateString(
                        getLocaleConfig(locale).hreflang
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Items */}
          <div className="rounded-2xl border border-[#e3d7c3] bg-white p-5 sm:p-6">
            <h2 className="mb-4 text-base font-extrabold text-[var(--site-ink)]">
              Items in This Order ({order.items?.length || 0})
            </h2>
            <div className="divide-y divide-[#efe5d5]">
              {order.items?.map((item) => (
                <div key={item.id} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#e3d7c3] bg-slate-50">
                    <Image
                      src={getProductImageUrl(
                        item.product?.image_urls || item.product?.images || [],
                        getDefaultProductImageWithSku(
                          item.product?.sku,
                          '/images/default-product.svg'
                        )
                      )}
                      alt={item.product?.name || 'Product'}
                      width={64}
                      height={64}
                      className="h-full w-full object-cover"
                      unoptimized
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    {item.product?.slug ? (
                      <Link
                        href={href(`/products/${item.product.slug}`)}
                        className="line-clamp-2 text-sm font-bold text-slate-950 hover:text-[var(--site-primary)]"
                      >
                        {item.product.name}
                      </Link>
                    ) : (
                      <p className="text-sm font-bold text-slate-950">
                        {item.product?.name || 'Product'}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.product?.sku ? `SKU: ${item.product.sku} · ` : ''}
                      Qty: {item.quantity}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-extrabold text-slate-950">
                      ${item.total_price.toFixed(2)}
                    </div>
                    <div className="text-xs text-slate-500">${item.unit_price.toFixed(2)} ea</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Support Footer */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#e3d7c3] bg-[#fffaf2] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-600 sm:text-sm">
              <p className="font-bold text-[var(--site-ink)]">Need help with this shipment?</p>
              <div className="mt-1 flex flex-wrap gap-4 text-xs font-semibold">
                <a href="mailto:sales@kavten.com" className="inline-flex items-center gap-1 hover:text-[var(--site-primary)]">
                  <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  sales@kavten.com
                </a>
                <a
                  href="https://wa.me/8619306210855"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[var(--site-primary)]"
                >
                  <PhoneIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  +86 193 0621 0855
                </a>
              </div>
            </div>
            <Link
              href={href(`/contact?inquiry_type=order&order=${encodeURIComponent(order.order_number)}`)}
              className="kv-btn kv-btn-red kv-btn-sm shrink-0"
            >
              Contact Support About This Order
            </Link>
          </div>
        </div>
      </div>
    </Layout>
  );
}
