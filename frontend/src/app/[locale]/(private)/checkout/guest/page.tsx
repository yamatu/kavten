'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import Link from 'next/link';
import Image from 'next/image';

import { useCart, cartItemUnitPrice, useRefreshCartPrices } from '@/store/cart.store';
import { useCustomer } from '@/store/customer.store';
import { OrderService, OrderCreateRequest } from '@/services/order.service';
import { ShippingRateService } from '@/services/shipping-rate.service';
import Layout from '@/components/layout/Layout';
import PayPalCheckout from '@/components/checkout/PayPalCheckout';
import CouponField from '@/components/checkout/CouponField';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import type { CouponValidateResponse } from '@/services/coupon.service';
import { formatCurrency, getProductImageUrl, getDefaultProductImageWithSku } from '@/lib/utils';
import { Order } from '@/types';
import { getErrorMessage } from '@/lib/errors';
import { trackAnalyticsEvent } from '@/lib/analytics-tracker';

import {
  CreditCardIcon,
  TruckIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ArrowLeftIcon,
  ClipboardDocumentIcon,
  BookOpenIcon,
  MapPinIcon,
  UserIcon,
  LockClosedIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';

interface GuestCheckoutForm {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  company?: string;
  shipping_address: string;
  shipping_address2: string;
  shipping_city: string;
  shipping_state: string;
  shipping_zip: string;
  shipping_country: string;
  billing_address: string;
  billing_city: string;
  billing_state: string;
  billing_zip: string;
  billing_country: string;
  notes?: string;
}

const COUNTRY_ALIASES: Record<string, string[]> = {
  US: ['united states', 'usa', 'america', '美国', '美利坚'],
  CA: ['canada', '加拿大'],
  GB: ['united kingdom', 'uk', 'britain', 'england', '英国'],
  DE: ['germany', 'deutschland', '德国'],
  FR: ['france', '法国'],
  AU: ['australia', '澳大利亚', '澳洲'],
  JP: ['japan', '日本'],
  CN: ['china', '中国', 'prc'],
  IT: ['italy', '意大利'],
  ES: ['spain', '西班牙'],
  NL: ['netherlands', 'holland', '荷兰'],
  KR: ['south korea', 'korea', '韩国'],
  SG: ['singapore', '新加坡'],
  HK: ['hong kong', '香港'],
  TW: ['taiwan', '台湾'],
};

const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
  'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois',
  'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts',
  'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
  'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota',
  'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina',
  'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
  'West Virginia', 'Wisconsin', 'Wyoming',
];

function matchesCountryQuery(code: string, name: string, q: string): boolean {
  const ql = q.trim().toLowerCase();
  if (!ql) return true;
  if (code.toLowerCase().includes(ql) || name.toLowerCase().includes(ql)) return true;
  const aliases = COUNTRY_ALIASES[code.toUpperCase()] || [];
  return aliases.some((a) => a.includes(ql));
}

export default function GuestCheckoutPage() {
  const router = useRouter();
  const { items, total, clearCart, hasHydrated } = useCart();
  useRefreshCartPrices();
  const { isAuthenticated, customer } = useCustomer();

  const [isProcessing, setIsProcessing] = useState(false);
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
  const [orderSnapshotItems, setOrderSnapshotItems] = useState(items);
  const [step, setStep] = useState<'form' | 'payment' | 'success'>('form');
  const [sameAsShipping, setSameAsShipping] = useState(true);

  const [shippingCountries, setShippingCountries] = useState<Array<{ country_code: string; country_name: string; currency: string }>>([]);
  const [freeShippingCodes, setFreeShippingCodes] = useState<string[]>([]);
  const [shippingMethod, setShippingMethod] = useState<'standard_free' | 'dhl_express_quote'>('standard_free');
  const [showDhlPayNow, setShowDhlPayNow] = useState(false);
  const [shippingFee, setShippingFee] = useState(0);
  const [quotingShipping, setQuotingShipping] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidateResponse | null>(null);
  const trackedCheckoutRef = useRef(false);

  useEffect(() => {
    if (!hasHydrated || trackedCheckoutRef.current || items.length === 0) return;
    trackedCheckoutRef.current = true;
    trackAnalyticsEvent('begin_checkout', {
      props: { items: items.reduce((sum, it) => sum + it.quantity, 0) },
      value: total,
    });
  }, [hasHydrated, items, total]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
  } = useForm<GuestCheckoutForm>({
    defaultValues: {
      shipping_country: '',
      billing_country: '',
    },
  });

  // Auto-fill if signed-in customer lands on guest checkout
  useEffect(() => {
    if (!isAuthenticated || !customer) return;
    if (customer.full_name) setValue('customer_name', customer.full_name);
    if (customer.email) setValue('customer_email', customer.email);
    if (customer.phone) setValue('customer_phone', customer.phone);
    if (customer.address) setValue('shipping_address', customer.address);
  }, [isAuthenticated, customer, setValue]);

  // Searchable country combobox state
  const [shipCountrySearch, setShipCountrySearch] = useState('');
  const [shipCountryOpen, setShipCountryOpen] = useState(false);
  const shipCountryRef = useRef<HTMLDivElement>(null);
  const [billCountrySearch, setBillCountrySearch] = useState('');
  const [billCountryOpen, setBillCountryOpen] = useState(false);
  const billCountryRef = useRef<HTMLDivElement>(null);

  const filteredShipCountries = useMemo(() => {
    return shippingCountries.filter((c) => matchesCountryQuery(c.country_code, c.country_name, shipCountrySearch));
  }, [shippingCountries, shipCountrySearch]);

  const filteredBillCountries = useMemo(() => {
    return shippingCountries.filter((c) => matchesCountryQuery(c.country_code, c.country_name, billCountrySearch));
  }, [shippingCountries, billCountrySearch]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (shipCountryRef.current && !shipCountryRef.current.contains(e.target as Node)) setShipCountryOpen(false);
      if (billCountryRef.current && !billCountryRef.current.contains(e.target as Node)) setBillCountryOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectShipCountry = useCallback((code: string, name: string) => {
    setValue('shipping_country', code, { shouldDirty: true, shouldValidate: true });
    setShipCountrySearch(`${name} (${code})`);
    setShipCountryOpen(false);
  }, [setValue]);

  const selectBillCountry = useCallback((code: string, name: string) => {
    setValue('billing_country', code, { shouldDirty: true, shouldValidate: true });
    setBillCountrySearch(`${name} (${code})`);
    setBillCountryOpen(false);
  }, [setValue]);

  const shippingCountry = watch('shipping_country');
  const totalWeightKg = items.reduce((sum, it) => sum + (Number(it.product.weight || 0) * Number(it.quantity || 0)), 0);

  // Fetch allowed shipping countries & auto-select default if only 1 configured (or US)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [countries, freeCountries] = await Promise.all([
          ShippingRateService.publicCountries(),
          ShippingRateService.publicFreeShippingCountries().catch(() => []),
        ]);
        if (!alive) return;
        setShippingCountries(countries);
        setFreeShippingCodes(freeCountries.map((c) => c.country_code));
        if (countries.length === 1) {
          selectShipCountry(countries[0].country_code, countries[0].country_name);
        } else if (!watch('shipping_country')) {
          const us = countries.find((c) => c.country_code === 'US');
          if (us) selectShipCountry(us.country_code, us.country_name);
        }
      } catch {
        if (alive) setShippingCountries([]);
      }
    })();
    return () => { alive = false; };
  }, [selectShipCountry]);

  // Calculate live shipping quote
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!shippingCountry) {
        setShippingFee(0);
        setQuotingShipping(false);
        return;
      }
      if (freeShippingCodes.includes('**') || freeShippingCodes.includes(shippingCountry)) {
        setShippingFee(0);
        setQuotingShipping(false);
        return;
      }
      setQuotingShipping(true);
      try {
        const q = await ShippingRateService.quote(shippingCountry, totalWeightKg || 0.5);
        if (alive) setShippingFee(Number(q.shipping_fee || 0));
      } catch {
        if (alive) setShippingFee(0);
      } finally {
        if (alive) setQuotingShipping(false);
      }
    })();
    return () => { alive = false; };
  }, [shippingCountry, totalWeightKg, freeShippingCodes]);

  // Do not redirect before cart hydration; empty cart renders a clear recovery card below.

  // Sync billing from shipping
  const watchedShipAddr = watch('shipping_address');
  const watchedShipAddr2 = watch('shipping_address2');
  const watchedShipCity = watch('shipping_city');
  const watchedShipState = watch('shipping_state');
  const watchedShipZip = watch('shipping_zip');

  useEffect(() => {
    if (sameAsShipping) {
      setValue('billing_address', [watchedShipAddr, watchedShipAddr2].filter(Boolean).join(', '));
      setValue('billing_city', watchedShipCity);
      setValue('billing_state', watchedShipState);
      setValue('billing_zip', watchedShipZip);
      setValue('billing_country', shippingCountry);
    }
  }, [sameAsShipping, watchedShipAddr, watchedShipAddr2, watchedShipCity, watchedShipState, watchedShipZip, shippingCountry, setValue]);

  const onSubmit = async (data: GuestCheckoutForm) => {
    if (!data.shipping_country) {
      toast.error('Please select a shipping destination country from the list.');
      return;
    }
    setIsProcessing(true);
    try {
      const shippingParts = [
        data.shipping_address,
        data.shipping_address2,
        data.shipping_city,
        data.shipping_state,
        data.shipping_zip,
      ].filter(Boolean);
      const billingParts = sameAsShipping
        ? shippingParts
        : [data.billing_address, data.billing_city, data.billing_state, data.billing_zip].filter(Boolean);

      const orderData: OrderCreateRequest = {
        customer_name: data.customer_name.trim(),
        customer_email: data.customer_email.trim(),
        customer_phone: data.customer_phone.trim(),
        shipping_address: shippingParts.join(', '),
        shipping_country: data.shipping_country,
        shipping_method: shippingMethod,
        billing_address: billingParts.join(', '),
        notes: [data.company ? `Company: ${data.company.trim()}` : '', data.notes?.trim() || ''].filter(Boolean).join('\n'),
        items: items.map((item) => ({
          product_id: item.product.id,
          variant_id: item.variant?.id || undefined,
          quantity: item.quantity,
          unit_price: cartItemUnitPrice(item),
        })),
        coupon_code: appliedCoupon?.valid ? appliedCoupon.code : undefined,
      };

      const order = await OrderService.createOrder(orderData);
      setOrderSnapshotItems([...items]);
      setCurrentOrder(order);
      setStep('payment');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast.success(shippingMethod === 'dhl_express_quote' ? 'Order saved! Contact us via WhatsApp or email for your DHL Express quote.' : 'Order details saved! Complete payment below.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Failed to create order'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePaymentSuccess = async (paidOrder: Order) => {
    setIsProcessing(true);
    try {
      setCurrentOrder(paidOrder);
      setStep('success');
      clearCart();
      trackAnalyticsEvent('purchase', {
        props: {
          order_number: paidOrder.order_number || '',
          currency: paidOrder.currency || 'USD',
        },
        value: Number(paidOrder.total_amount) || 0,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast.success('Payment confirmed! Your order confirmation is on its way.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Payment processing failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePaymentError = (error: unknown) => {
    console.error('Payment error:', error);
    toast.error('Payment could not be completed. Please try again.');
  };

  const isFreeShipping = shippingMethod === 'standard_free' && (freeShippingCodes.includes('**') || Boolean(shippingCountry && freeShippingCodes.includes(shippingCountry)));
  const couponDiscount = appliedCoupon?.valid ? Number(appliedCoupon.discount_amount) || 0 : 0;
  const grandTotal = Math.max(0, total - couponDiscount) + (isFreeShipping ? 0 : shippingFee);
  const displayItems = step === 'form' ? items : orderSnapshotItems;

  const copyOrderNum = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      toast.success('Order number copied!');
    } catch {
      toast.error('Copy failed');
    }
  };

  if (!hasHydrated && step === 'form') {
    return (
      <Layout>
        <div className="site-page-shell flex min-h-[60vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#e5d9c6] border-t-[var(--site-primary)]" />
            <p className="text-xs font-semibold text-slate-600">Loading your checkout...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (items.length === 0 && step === 'form') {
    return (
      <Layout>
        <div className="site-page-shell flex min-h-[65vh] items-center justify-center px-4 py-12">
          <div className="site-panel max-w-md w-full p-8 text-center space-y-4">
            <h1 className="text-xl font-extrabold text-slate-950">Your cart is empty</h1>
            <p className="text-sm text-slate-600">Add a working model engine or kit to proceed to checkout.</p>
            <Link
              href="/products"
              className="inline-flex items-center justify-center rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:opacity-95"
            >
              Browse Model Engines →
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  const stepIdx = step === 'form' ? 0 : step === 'payment' ? 1 : 2;

  return (
    <Layout>
      <div className="site-page-shell min-h-screen py-8 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="site-chip">
                {isAuthenticated ? 'Express Checkout' : 'Guest Checkout'}
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                {step === 'form'
                  ? 'Shipping & Order Details'
                  : step === 'payment'
                  ? 'Complete Secure Payment'
                  : 'Order Confirmed!'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                Working model engines &amp; mechanical kits · FREE worldwide tracked shipping · Optional DHL Express
              </p>
            </div>
            {!isAuthenticated && step === 'form' && (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/login?returnUrl=/checkout/guest"
                  className="text-xs font-bold text-[var(--site-primary)] hover:underline"
                >
                  Already have an account? Sign in →
                </Link>
                <div className="w-44"><GoogleSignInButton returnUrl="/checkout/guest" label="Google Sign In" compact /></div>
              </div>
            )}
          </div>

          {/* Connected 3-Step Checkout Progress Bar */}
          <div className="mb-8 rounded-2xl border-2 border-[var(--site-ink)] bg-white px-4 py-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)] sm:px-8">
            <div className="relative mx-auto max-w-2xl">
              <div className="absolute top-4 left-[14%] right-[14%] h-1 rounded-full bg-[#e9dfd0]">
                <div
                  className="h-full rounded-full bg-[var(--site-primary)] transition-all duration-500"
                  style={{ width: stepIdx === 0 ? '0%' : stepIdx === 1 ? '50%' : '100%' }}
                />
              </div>
              <div className="relative grid grid-cols-3 text-center">
                {[
                  { label: '1. Order Details', sub: 'Contact & address' },
                  { label: '2. Payment', sub: 'PayPal / Card' },
                  { label: '3. Complete', sub: 'Confirmation' },
                ].map((s, i) => {
                  const done = i < stepIdx;
                  const active = i === stepIdx;
                  return (
                    <div key={s.label} className="flex flex-col items-center">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold transition-all ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : active
                            ? 'bg-[var(--site-primary)] text-white ring-4 ring-red-100'
                            : 'border-2 border-[#dfd3c0] bg-[#faf7f2] text-slate-500'
                        }`}
                      >
                        {done ? <CheckCircleIcon className="h-5 w-5" /> : i + 1}
                      </div>
                      <span className={`mt-1.5 text-xs font-bold sm:text-sm ${active || done ? 'text-slate-950' : 'text-slate-400'}`}>
                        {s.label}
                      </span>
                      <span className="hidden text-[11px] text-slate-500 sm:block">{s.sub}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ==================== STEP 1: ORDER DETAILS ==================== */}
          {step === 'form' && (
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* Left Column: Customer & Shipping Form */}
                <div className="lg:col-span-7 min-w-0 space-y-6">
                  {/* Card 1: Contact Details */}
                  <div className="site-panel p-5 sm:p-6">
                    <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-[var(--site-primary)]">
                        <UserIcon className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Contact Information</h2>
                        <p className="text-xs text-slate-500">Order confirmation, live tracking &amp; PDF engine manuals go here</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">Full Name *</label>
                        <input
                          {...register('customer_name', { required: 'Please enter recipient full name' })}
                          placeholder="e.g. Alex Miller"
                          autoComplete="name"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.customer_name && <p className="mt-1 text-xs font-medium text-red-600">{errors.customer_name.message}</p>}
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">Email Address *</label>
                        <input
                          type="email"
                          {...register('customer_email', {
                            required: 'Email is required',
                            pattern: { value: /^\S+@\S+\.\S+$/i, message: 'Enter a valid email address' },
                          })}
                          placeholder="you@example.com"
                          autoComplete="email"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.customer_email && <p className="mt-1 text-xs font-medium text-red-600">{errors.customer_email.message}</p>}
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">Phone (For Carrier Delivery) *</label>
                        <input
                          type="tel"
                          {...register('customer_phone', { required: 'Phone is required by international couriers' })}
                          placeholder="+1 (555) 234-5678"
                          autoComplete="tel"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.customer_phone && <p className="mt-1 text-xs font-medium text-red-600">{errors.customer_phone.message}</p>}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">Company / School / Lab (Optional)</label>
                        <input
                          {...register('company')}
                          placeholder="Optional organization name"
                          autoComplete="organization"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Shipping Address */}
                  <div className="site-panel p-5 sm:p-6">
                    <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                        <MapPinIcon className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Shipping Address</h2>
                        <p className="text-xs text-slate-500">Select your destination country first to calculate live shipping</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Country Selector (Top of Shipping Card for instant shipping calculation!) */}
                      <div ref={shipCountryRef} className="relative sm:col-span-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">Destination Country / Region *</label>
                          {shippingCountries.length > 0 && shippingCountries.length <= 6 && (
                            <div className="flex flex-wrap gap-1.5">
                              {shippingCountries.map((c) => (
                                <button
                                  key={c.country_code}
                                  type="button"
                                  onClick={() => selectShipCountry(c.country_code, c.country_name)}
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border transition-colors ${
                                    shippingCountry === c.country_code
                                      ? 'border-[var(--site-primary)] bg-red-50 text-[var(--site-primary)]'
                                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {c.country_name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input type="hidden" {...register('shipping_country', { required: 'Please select a shipping country' })} />
                        <div className="relative">
                          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                          <input
                            type="text"
                            value={shipCountrySearch}
                            onFocus={() => setShipCountryOpen(true)}
                            onChange={(e) => {
                              setShipCountrySearch(e.target.value);
                              setShipCountryOpen(true);
                              if (!e.target.value) setValue('shipping_country', '');
                            }}
                            placeholder="Search country (e.g. United States, UK, Germany)..."
                            className="site-input w-full pl-9 pr-8 py-2.5 text-sm"
                          />
                          {shipCountrySearch && (
                            <button
                              type="button"
                              onClick={() => {
                                setShipCountrySearch('');
                                setValue('shipping_country', '');
                                setShipCountryOpen(true);
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-700 px-1"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        {shipCountryOpen && (
                          <ul className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                            {filteredShipCountries.length === 0 ? (
                              <li className="px-3.5 py-3 text-xs text-slate-600">
                                Destination not yet in instant checkout rates. Email{' '}
                                <a href="mailto:service@kavten.com" className="font-bold text-blue-700 underline">service@kavten.com</a>{' '}
                                for an express shipping quote.
                              </li>
                            ) : (
                              filteredShipCountries.map((c) => (
                                <li
                                  key={c.country_code}
                                  onClick={() => selectShipCountry(c.country_code, c.country_name)}
                                  className={`cursor-pointer px-3.5 py-2.5 text-sm flex items-center justify-between hover:bg-red-50 ${
                                    shippingCountry === c.country_code ? 'bg-red-50/70 font-bold text-[var(--site-primary)]' : 'text-slate-800'
                                  }`}
                                >
                                  <span>{c.country_name}</span>
                                  <span className="font-mono text-xs text-slate-400">{c.country_code}</span>
                                </li>
                              ))
                            )}
                          </ul>
                        )}
                        {errors.shipping_country && <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_country.message}</p>}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">Street Address *</label>
                        <input
                          {...register('shipping_address', { required: 'Street address is required' })}
                          placeholder="House number and street name"
                          autoComplete="address-line1"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.shipping_address && <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_address.message}</p>}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">
                          Apartment, Suite, Unit, Building / Room # *
                        </label>
                        <input
                          {...register('shipping_address2', {
                            required: 'Please enter your apartment, suite, building/unit, or "House" if a standalone home',
                          })}
                          placeholder='Building, Apt, Suite, Floor, or Unit (enter "House" if standalone home)'
                          autoComplete="address-line2"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.shipping_address2 && (
                          <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_address2.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">City *</label>
                        <input
                          {...register('shipping_city', { required: 'City is required' })}
                          placeholder="City"
                          autoComplete="address-level2"
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                        />
                        {errors.shipping_city && <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_city.message}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">State / Province *</label>
                        {shippingCountry === 'US' ? (
                          <select
                            {...register('shipping_state', { required: 'Please select a state' })}
                            autoComplete="address-level1"
                            className="site-input w-full px-3.5 py-2.5 text-sm bg-white"
                          >
                            <option value="">Select US state...</option>
                            {US_STATES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...register('shipping_state')}
                            placeholder="State / Province / Region"
                            autoComplete="address-level1"
                            className="site-input w-full px-3.5 py-2.5 text-sm"
                          />
                        )}
                        {errors.shipping_state && <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_state.message}</p>}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">ZIP / Postal Code *</label>
                        <input
                          {...register('shipping_zip', { required: 'ZIP / Postal code is required' })}
                          placeholder="e.g. 90210"
                          autoComplete="postal-code"
                          className="site-input w-full px-3.5 py-2.5 text-sm sm:max-w-xs"
                        />
                        {errors.shipping_zip && <p className="mt-1 text-xs font-medium text-red-600">{errors.shipping_zip.message}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Billing Address & Delivery Notes */}
                  <div className="site-panel p-5 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Billing Address</h2>
                        <p className="text-xs text-slate-500">Used for payment verification &amp; invoice records</p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameAsShipping}
                          onChange={(e) => setSameAsShipping(e.target.checked)}
                          className="rounded border-gray-300 text-[var(--site-primary)]"
                        />
                        Same as shipping
                      </label>
                    </div>

                    {!sameAsShipping && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">Billing Street *</label>
                          <input {...register('billing_address', { required: !sameAsShipping ? 'Billing street is required' : false })} className="site-input w-full px-3.5 py-2 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">City *</label>
                          <input {...register('billing_city', { required: !sameAsShipping ? 'City is required' : false })} className="site-input w-full px-3.5 py-2 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">State / Province</label>
                          <input {...register('billing_state')} className="site-input w-full px-3.5 py-2 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">Postal Code *</label>
                          <input {...register('billing_zip', { required: !sameAsShipping ? 'ZIP is required' : false })} className="site-input w-full px-3.5 py-2 text-sm" />
                        </div>
                        <div ref={billCountryRef} className="relative">
                          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">Country *</label>
                          <input type="hidden" {...register('billing_country')} />
                          <input
                            type="text"
                            value={billCountrySearch}
                            onFocus={() => setBillCountryOpen(true)}
                            onChange={(e) => { setBillCountrySearch(e.target.value); setBillCountryOpen(true); }}
                            placeholder="Search country..."
                            className="site-input w-full px-3.5 py-2 text-sm"
                          />
                          {billCountryOpen && (
                            <ul className="absolute z-20 mt-1 w-full max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                              {filteredBillCountries.map((c) => (
                                <li key={c.country_code} onClick={() => selectBillCountry(c.country_code, c.country_name)} className="cursor-pointer px-3 py-2 text-xs hover:bg-red-50">
                                  {c.country_name} ({c.country_code})
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Shipping Method: Free Worldwide Standard vs DHL Express Quote */}
                    <div className="pt-4 border-t border-slate-100 space-y-2.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-800">
                        Shipping Method *
                      </label>
                      <div className="grid grid-cols-1 gap-2.5">
                        <label
                          className={`flex items-start gap-3 rounded-xl border-2 p-3.5 cursor-pointer transition ${
                            shippingMethod === 'standard_free'
                              ? 'border-emerald-600 bg-emerald-50/60'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="shipping_method_radio"
                            checked={shippingMethod === 'standard_free'}
                            onChange={() => setShippingMethod('standard_free')}
                            className="mt-1 h-4 w-4 text-emerald-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-slate-950">Standard Tracked Worldwide Shipping</span>
                              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                FREE ($0.00)
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">
                              Free door-to-door tracked shipping worldwide with protective foam export packing.
                            </p>
                          </div>
                        </label>

                        <label
                          className={`flex items-start gap-3 rounded-xl border-2 p-3.5 cursor-pointer transition ${
                            shippingMethod === 'dhl_express_quote'
                              ? 'border-amber-600 bg-amber-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="shipping_method_radio"
                            checked={shippingMethod === 'dhl_express_quote'}
                            onChange={() => setShippingMethod('dhl_express_quote')}
                            className="mt-1 h-4 w-4 text-amber-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-slate-950">DHL Express (Fast Shipping)</span>
                              <span className="rounded-full border border-amber-500 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950">
                                Contact for Quote
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">
                              Extra express shipping fee calculated separately. Submit your order first without paying — our team will add the exact DHL rate and push a direct payment link to your webpage &amp; email.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">Order / Delivery Notes (Optional)</label>
                      <textarea
                        {...register('notes')}
                        rows={2}
                        className="site-input w-full px-3.5 py-2.5 text-sm"
                        placeholder="Delivery gate code, gift message, or special workshop instructions..."
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Sticky Order Summary (100% ZERO OVERFLOW!) */}
                <div className="lg:col-span-5 min-w-0">
                  <div className="site-panel sticky top-24 p-5 sm:p-6 overflow-hidden">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                      <h2 className="text-base font-extrabold text-slate-950">Order Summary</h2>
                      <span className="rounded-full bg-[#faf4e8] border border-[#e3d7c3] px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        {items.reduce((s, it) => s + it.quantity, 0)} items
                      </span>
                    </div>

                    {/* Items with Thumbnails, 2-Line Clamped Title & Guaranteed Non-Overflowing Price */}
                    <div className="space-y-3.5 mb-5 max-h-[340px] overflow-y-auto pr-1">
                      {items.map((item) => {
                        const unit = cartItemUnitPrice(item);
                        const imgSrc = getProductImageUrl(
                          item.product.image_urls || item.product.images || [],
                          getDefaultProductImageWithSku(item.product.sku, '/images/placeholder-image.png')
                        );
                        return (
                          <div key={`${item.product.id}:${item.variant?.id || 0}`} className="flex items-start gap-3 min-w-0">
                            <div className="relative h-14 w-14 shrink-0 rounded-xl border border-[#e6dccd] bg-white overflow-hidden">
                              <Image src={imgSrc} alt={item.product.name} width={56} height={56} className="h-full w-full object-contain p-1" unoptimized />
                              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-extrabold text-white">
                                {item.quantity}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                                {item.product.name}
                              </p>
                              {item.variant && (
                                <p className="mt-0.5 text-[11px] font-medium text-slate-500 truncate">{item.variant.name}</p>
                              )}
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {formatCurrency(unit)} × {item.quantity}
                              </p>
                            </div>
                            <div className="shrink-0 text-right text-sm font-extrabold text-slate-950 tabular-nums whitespace-nowrap">
                              {formatCurrency(unit * item.quantity)}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Coupon */}
                    <div className="py-3.5 border-t border-slate-100">
                      <CouponField
                        subtotal={total}
                        customerEmail={watch('customer_email') || ''}
                        applied={appliedCoupon}
                        onApplied={setAppliedCoupon}
                      />
                    </div>

                    {/* Totals Breakdown */}
                    <div className="border-t border-slate-100 pt-3.5 space-y-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Subtotal</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{formatCurrency(total)}</span>
                      </div>
                      {couponDiscount > 0 && (
                        <div className="flex items-center justify-between gap-2 text-emerald-700">
                          <span>Coupon ({appliedCoupon?.code})</span>
                          <span className="font-bold tabular-nums">−{formatCurrency(couponDiscount)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 flex items-center gap-1.5">
                          <TruckIcon className="h-4 w-4 text-slate-400" />
                          Tracked Shipping {shippingCountry ? `(${shippingCountry})` : ''}
                        </span>
                        {quotingShipping ? (
                          <span className="text-xs text-slate-400">Calculating...</span>
                        ) : shippingCountry ? (
                          isFreeShipping ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">FREE</span>
                          ) : (
                            <span className="font-semibold text-slate-900 tabular-nums">{formatCurrency(shippingFee)}</span>
                          )
                        ) : (
                          <span className="text-xs text-amber-700 font-medium">Select country</span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-2 border-t-2 border-slate-900/10 pt-3">
                        <span className="text-base font-extrabold text-slate-950">Total (USD)</span>
                        <span className="text-2xl font-black text-[var(--site-primary)] tabular-nums">{formatCurrency(grandTotal)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isProcessing || quotingShipping}
                      className="site-primary-action site-buy-action w-full mt-5 px-5 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isProcessing ? 'Creating Order...' : shippingMethod === 'dhl_express_quote' ? 'Submit Order for DHL Express Quote →' : 'Continue to Secure Payment →'}
                    </button>

                    {/* Trust Highlights */}
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <ShieldCheckIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>PayPal Buyer Protection &amp; Encrypted Card Checkout</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <WrenchScrewdriverIcon className="h-4 w-4 text-blue-600 shrink-0" />
                        <span>Bench QC checked · PDF manuals emailed upon payment</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <LockClosedIcon className="h-4 w-4 text-slate-500 shrink-0" />
                        <span>Support anytime: <a href="mailto:service@kavten.com" className="font-semibold text-blue-700 hover:underline">service@kavten.com</a></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* ==================== STEP 2: PAYMENT (2-COLUMN POLISHED) ==================== */}
          {step === 'payment' && currentOrder && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* Left: Payment Gateway */}
              <div className="lg:col-span-7 min-w-0 space-y-4">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                  Back to edit shipping address or contact info
                </button>

                <div className="site-panel p-6 sm:p-7">
                  <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                        <CreditCardIcon className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-lg font-extrabold text-slate-950">Pay with PayPal or Card</h2>
                        <p className="text-xs text-slate-500">Order <span className="font-mono font-bold text-slate-800">#{currentOrder.order_number}</span></p>
                      </div>
                    </div>
                  </div>

                  {shippingMethod === 'dhl_express_quote' && !showDhlPayNow ? (
                    <div className="space-y-4">
                      <div className="rounded-2xl border-2 border-[#1f1b18] bg-[#fffbeb] p-5 space-y-3">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-3 py-1 text-[11px] font-extrabold text-amber-950">
                          DHL EXPRESS QUOTE REQUESTED
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-950">
                          Order #{currentOrder.order_number} Saved — Ready for DHL Quote
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          No payment has been charged yet. Reach out to our workshop team with your order number — we will calculate the exact DHL Express fee to <strong>{currentOrder.shipping_country}</strong>, update your order total, and email you a direct one-click payment link.
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <a
                            href={`https://wa.me/8619306210855?text=${encodeURIComponent(`Hi Kavten, I requested a DHL Express shipping quote for Order #${currentOrder.order_number} (${currentOrder.shipping_country}). Please let me know the DHL shipping fee!`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center rounded-full border-2 border-[#1f1b18] bg-[#16a34a] px-5 py-2.5 text-xs font-extrabold text-white hover:opacity-95"
                          >
                            WhatsApp for Fast DHL Quote →
                          </a>
                          <a
                            href={`mailto:service@kavten.com?subject=${encodeURIComponent(`DHL Express Quote Request — Order ${currentOrder.order_number}`)}&body=${encodeURIComponent(`Hi Kavten Team,

Please quote DHL Express shipping for my order ${currentOrder.order_number} to ${currentOrder.shipping_country}.

Thank you!`)}`}
                            className="inline-flex items-center justify-center rounded-full border-2 border-[#1f1b18] bg-white px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#faf5ec]"
                          >
                            Email service@kavten.com
                          </a>
                          <Link
                            href={`/orders/pay/${encodeURIComponent(currentOrder.order_number)}`}
                            className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-slate-900"
                          >
                            Bookmark Order Payment Page
                          </Link>
                        </div>
                      </div>
                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => setShowDhlPayNow(true)}
                          className="text-xs font-bold text-slate-500 underline hover:text-slate-900"
                        >
                          Changed your mind? Pay now with FREE Standard Tracked Shipping instead →
                        </button>
                      </div>
                    </div>
                  ) : (
                  <PayPalCheckout
                    orderId={currentOrder.id}
                    orderNumber={currentOrder.order_number}
                    amount={currentOrder.total_amount}
                    currency={currentOrder.currency || 'USD'}
                    onSuccess={handlePaymentSuccess}
                    onError={handlePaymentError}
                    disabled={isProcessing}
                  />
                  )}

                  {isProcessing && (
                    <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[var(--site-primary)]" />
                      Confirming payment &amp; preparing receipt...
                    </div>
                  )}

                  <p className="mt-5 text-center text-xs text-slate-500">
                    Need help checking out? Email <a href="mailto:service@kavten.com" className="font-bold text-blue-700 underline">service@kavten.com</a> or WhatsApp +86 193 0621 0855
                  </p>
                </div>
              </div>

              {/* Right: Verified Order Review */}
              <div className="lg:col-span-5 min-w-0">
                <div className="site-panel p-5 sm:p-6 space-y-4 overflow-hidden">
                  <h3 className="text-base font-extrabold text-slate-950 border-b border-slate-100 pb-3">Order Review</h3>
                  <div className="rounded-xl bg-[#faf7f2] border border-[#e6dccd] p-3.5 text-xs space-y-1">
                    <p className="font-bold text-slate-900">{currentOrder.customer_name}</p>
                    <p className="text-slate-600">{currentOrder.customer_email} · {currentOrder.customer_phone}</p>
                    <p className="text-slate-600 pt-1">{currentOrder.shipping_address}{currentOrder.shipping_country ? `, ${currentOrder.shipping_country}` : ''}</p>
                  </div>

                  <div className="space-y-3">
                    {displayItems.map((item) => {
                      const unit = cartItemUnitPrice(item);
                      return (
                        <div key={`${item.product.id}:${item.variant?.id || 0}`} className="flex items-start justify-between gap-3 text-xs min-w-0">
                          <span className="text-slate-700 line-clamp-2 min-w-0 flex-1">
                            {item.product.name} <strong className="text-slate-950">×{item.quantity}</strong>
                          </span>
                          <span className="font-bold text-slate-950 tabular-nums shrink-0">{formatCurrency(unit * item.quantity)}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatCurrency(currentOrder.subtotal_amount || total)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Shipping</span>
                      <span className="tabular-nums">{(currentOrder.shipping_fee || 0) > 0 ? formatCurrency(currentOrder.shipping_fee || 0) : 'FREE'}</span>
                    </div>
                    {(currentOrder.discount_amount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Discount</span>
                        <span className="tabular-nums">−{formatCurrency(currentOrder.discount_amount || 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-extrabold text-slate-950 border-t border-slate-200 pt-2.5">
                      <span>Total Due</span>
                      <span className="text-[var(--site-primary)] tabular-nums">{formatCurrency(currentOrder.total_amount)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== STEP 3: ORDER COMPLETE ==================== */}
          {step === 'success' && currentOrder && (
            <div className="mx-auto max-w-3xl space-y-6">
              <div className="site-panel p-6 sm:p-8 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50">
                  <CheckCircleIcon className="h-10 w-10" />
                </div>
                <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                  Payment Verified · Order Confirmed
                </span>
                <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-950">
                  Thank you, {currentOrder.customer_name || 'Builder'}!
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
                  Your order confirmation (including linked PDF engine manuals) has been sent to{' '}
                  <strong className="text-slate-900">{currentOrder.customer_email}</strong>.
                </p>

                {/* Order Reference Box */}
                <div className="mt-6 rounded-2xl border-2 border-[#e3d7c3] bg-[#faf7f2] p-5 text-left grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Order Number</span>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-lg font-black text-slate-950 break-all">{currentOrder.order_number}</span>
                      <button
                        type="button"
                        onClick={() => copyOrderNum(currentOrder.order_number)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                      >
                        <ClipboardDocumentIcon className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Paid</span>
                    <div className="mt-1 text-xl font-black text-[var(--site-primary)] tabular-nums">
                      {formatCurrency(currentOrder.total_amount)}
                    </div>
                  </div>
                </div>

                {/* What Happens Next Timeline */}
                <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-left">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-4">What Happens Next</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      { n: '1', title: 'Confirmed', desc: 'Receipt & PDF manuals emailed', done: true },
                      { n: '2', title: 'Bench QC & Pack', desc: 'Parts check & export-grade foam protection', done: false },
                      { n: '3', title: 'Tracked Dispatch', desc: 'Tracking # emailed automatically', done: false },
                      { n: '4', title: 'Delivery & Setup', desc: 'Workshop support via service@kavten.com', done: false },
                    ].map((st) => (
                      <div key={st.n} className={`rounded-xl p-3 border ${st.done ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-100 bg-slate-50/70'}`}>
                        <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                          <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white ${st.done ? 'bg-emerald-600' : 'bg-slate-400'}`}>
                            {st.done ? '✓' : st.n}
                          </span>
                          {st.title}
                        </div>
                        <p className="mt-1.5 text-slate-600 leading-relaxed">{st.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Primary CTAs */}
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Link
                    href={`/orders/track/${currentOrder.order_number}`}
                    className="site-primary-action site-buy-action sm:col-span-2 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-extrabold"
                  >
                    <TruckIcon className="h-4 w-4" />
                    Track My Order Live →
                  </Link>
                  <Link
                    href="/manuals"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-white px-4 py-3 text-sm font-bold text-[var(--site-ink)] hover:bg-[#faf4e8]"
                  >
                    <BookOpenIcon className="h-4 w-4" />
                    PDF Manuals
                  </Link>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100 text-xs text-slate-500">
                  <Link href="/products" className="font-bold text-slate-700 hover:underline">
                    ← Continue Shopping
                  </Link>
                  <span>
                    Questions about your order? Email{' '}
                    <a href="mailto:service@kavten.com" className="font-bold text-blue-700 hover:underline">service@kavten.com</a>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
