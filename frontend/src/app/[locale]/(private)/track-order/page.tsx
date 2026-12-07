'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowTopRightOnSquareIcon,
  CheckBadgeIcon,
  ClockIcon,
  CubeIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  PhoneIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Order Confirmed',
    time: 'Instant',
    desc: 'Confirmation email sent with your ORD number.',
    Icon: CheckBadgeIcon,
  },
  {
    step: '02',
    title: 'QC & Protective Packing',
    time: '1–3 Business Days',
    desc: 'Parts checked and foam-packed at our warehouse.',
    Icon: CubeIcon,
  },
  {
    step: '03',
    title: 'Tracked International Transit',
    time: '3–14 Business Days',
    desc: 'Tracking number emailed; live carrier scans begin.',
    Icon: TruckIcon,
  },
  {
    step: '04',
    title: 'Delivered',
    time: '7-Day Inspection',
    desc: 'Inspect parts on arrival; reach out if anything is amiss.',
    Icon: GlobeAltIcon,
  },
];

const DELIVERY_PREVIEW = [
  { region: 'US, Canada, UK, Germany, France, Spain, Italy, Australia, Japan, Korea, SE Asia', eta: '3–14 Business Days' },
  { region: 'Netherlands, Belgium, Luxembourg, South Africa', eta: '5–15 Business Days' },
  { region: 'Austria, Sweden, Switzerland, Poland, Czechia, Ireland, New Zealand & EU', eta: '7–14 Business Days' },
  { region: 'Brazil, Mexico, Colombia, Peru, Chile, Argentina', eta: '7–21 Business Days' },
  { region: 'Other Countries & Remote Areas', eta: 'Up to 30 Days' },
];

export default function TrackOrderPage() {
  const [query, setQuery] = useState('');
  const [carrierTracking, setCarrierTracking] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();
  const { href } = usePublicI18n();

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError('Please enter your Kavten Order Number (e.g. ORD-...) or Tracking Number.');
      return;
    }
    setError('');
    router.push(href(`/orders/track/${encodeURIComponent(trimmed)}`));
  };

  const handle17Track = (e: React.FormEvent) => {
    e.preventDefault();
    const num = carrierTracking.trim();
    if (!num) return;
    window.open(`https://t.17track.net/en#nums=${encodeURIComponent(num)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Layout>
      <main className="min-h-screen bg-[var(--site-cream)]">
        {/* Hero + Lookup Box */}
        <section className="kv-dots border-b-2 border-[var(--site-ink)] bg-gradient-to-b from-[#fffaf0] to-[var(--site-cream)]">
          <div className="mx-auto max-w-4xl px-4 py-10 text-center sm:px-6 sm:py-14 lg:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
              <TruckIcon className="h-4 w-4" />
              Order &amp; Parcel Tracking
            </span>
            <h1 className="kv-display mt-3 text-3xl font-extrabold text-[var(--site-ink)] sm:text-5xl">
              Track Your Order
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
              Enter your Kavten Order Number or Carrier Tracking Number to check dispatch status, items, and live international courier updates.
            </p>

            {/* Primary Order Lookup Card */}
            <div className="mx-auto mt-7 max-w-xl rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 text-left shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-7">
              <form onSubmit={handleOrderSubmit} className="space-y-4">
                <div>
                  <label htmlFor="order-lookup" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Order Number or Tracking Number
                  </label>
                  <input
                    id="order-lookup"
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setError('');
                    }}
                    placeholder="e.g. ORD-20261205-XXXXXX"
                    className="site-input w-full px-4 py-3 font-mono text-base font-semibold tracking-wide"
                    autoFocus
                  />
                  {error && <p className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
                </div>
                <button
                  type="submit"
                  className="kv-btn kv-btn-red flex w-full items-center justify-center gap-2 py-3.5 text-sm sm:text-base"
                >
                  <MagnifyingGlassIcon className="h-5 w-5" />
                  Track Order Status
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500">
                Your order number was emailed to you immediately after checkout. Signed-in buyers can also view all orders in{' '}
                <Link href={href('/account')} className="font-bold text-[var(--site-primary)] underline">
                  My Account
                </Link>
                .
              </p>

              {/* Direct 17TRACK Carrier Lookup */}
              <div className="mt-5 border-t border-[#efe5d5] pt-4">
                <p className="mb-2 text-xs font-bold text-slate-700">
                  Already have a carrier tracking number? Check live scans on 17TRACK:
                </p>
                <form onSubmit={handle17Track} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={carrierTracking}
                    onChange={(e) => setCarrierTracking(e.target.value)}
                    placeholder="Paste courier tracking number…"
                    className="site-input min-w-0 flex-1 px-3.5 py-2 font-mono text-xs sm:text-sm"
                  />
                  <button
                    type="submit"
                    className="site-secondary-action inline-flex shrink-0 items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold"
                  >
                    Open 17TRACK
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Step Delivery Guide + Regional Reference */}
        <div className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <section>
            <div className="mb-5 text-center sm:text-left">
              <h2 className="kv-display text-2xl font-extrabold text-[var(--site-ink)]">
                How Your Order Travels
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Total Delivery Time = Processing Time (1–3 business days) + International Shipping Time.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {JOURNEY_STEPS.map(({ step, title, time, desc, Icon }) => (
                <div
                  key={step}
                  className="rounded-2xl border-2 border-[#e5d9c5] bg-white p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--site-primary)] text-xs font-extrabold text-white">
                      {step}
                    </span>
                    <Icon className="h-5 w-5 text-slate-400" />
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-[var(--site-ink)]">{title}</h3>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--site-primary)]">
                    <ClockIcon className="h-3.5 w-3.5" />
                    {time}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Regional Delivery Table */}
          <section className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[4px_4px_0_rgba(31,27,24,0.08)] sm:p-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)]">
                  Estimated Transit Time by Region
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Tracking scans typically appear 24–72 hours after dispatch while parcels clear export sorting.
                </p>
              </div>
              <Link
                href={href('/shipping-policy')}
                className="text-xs font-extrabold text-[var(--site-primary)] hover:underline"
              >
                Full Shipping Policy →
              </Link>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#ebe1d1]">
              <table className="min-w-full divide-y divide-[#ebe1d1] text-left text-xs sm:text-sm">
                <thead className="bg-[var(--site-cream)]">
                  <tr>
                    <th className="px-4 py-2.5 font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
                      Destination Region
                    </th>
                    <th className="whitespace-nowrap px-4 py-2.5 font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
                      Estimated Time
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2eadc]">
                  {DELIVERY_PREVIEW.map((row) => (
                    <tr key={row.region}>
                      <td className="px-4 py-2.5 text-slate-700">{row.region}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-bold text-slate-950">{row.eta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Need Help With a Shipment */}
          <section className="rounded-2xl border border-[#e3d7c3] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[var(--site-ink)] sm:text-lg">
                  Can&apos;t find your tracking update?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Send your Order Number to our support team and we will check carrier status manually for you.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-4 text-xs font-bold text-[var(--site-ink)]">
                  <a href="mailto:service@kavten.com" className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]">
                    <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                    service@kavten.com
                  </a>
                  <a
                    href="https://wa.me/8619306210855"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]"
                  >
                    <PhoneIcon className="h-4 w-4 text-[var(--site-primary)]" />
                    WhatsApp +86 193 0621 0855
                  </a>
                </div>
              </div>
              <Link href={href('/contact?inquiry_type=order')} className="kv-btn kv-btn-red kv-btn-sm shrink-0">
                Contact Shipping Support
              </Link>
            </div>
          </section>
        </div>
      </main>
    </Layout>
  );
}
