'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import {
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
  ClockIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  InformationCircleIcon,
  PhoneIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';
import ContactService, {
  type ContactCreateRequest,
  type ContactInquiryType,
} from '@/services/contact.service';
import { TurnstileService } from '@/services/turnstile.service';
import TurnstileWidget, { type TurnstileWidgetHandle } from '@/components/common/TurnstileWidget';
import PublicLayout from '@/components/layout/PublicLayout';
import { getSiteUrl } from '@/lib/url';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { createPageText, type PageData } from '@/lib/page-content';
import { CONTACT_PAGE_SCHEMA } from '@/lib/page-content-schema';

const siteUrl = getSiteUrl();

const INQUIRY_OPTIONS: Array<{ value: ContactInquiryType; label: string }> = [
  { value: 'order', label: 'Order Status & Shipping' },
  { value: 'warranty', label: 'Warranty / RMA / Damaged Arrival' },
  { value: 'parts', label: 'Spare Parts & Compatibility' },
  { value: 'technical', label: 'Technical, Assembly & Tuning Help' },
  { value: 'wholesale', label: 'Wholesale, Distributor & STEM Education' },
  { value: 'general', label: 'General Question' },
];

const contactPageSchema = {
  '@context': 'https://schema.org',
  '@type': 'ContactPage',
  name: 'Contact Kavten',
  description:
    'Contact Kavten customer support for order tracking, 30-day RMA returns, warranty help, spare parts compatibility, and wholesale inquiries.',
  url: `${siteUrl}/contact`,
  mainEntity: {
    '@type': 'Organization',
    name: 'Kavten',
    telephone: '+86-19306210855',
    email: 'sales@kavten.com',
    areaServed: 'Worldwide',
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '09:00',
        closes: '18:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Saturday'],
        opens: '09:00',
        closes: '17:00',
      },
    ],
  },
};

function ContactContent({ data }: { data: PageData }) {
  const { locale, t, href } = usePublicI18n();
  const text = createPageText(CONTACT_PAGE_SCHEMA, data, locale, (key) => t(key));

  const supportEmail = text('email') || 'sales@kavten.com';
  const supportPhone = text('phone') || '+86 193 0621 0855';
  const phoneDigits = supportPhone.replace(/[^\d]/g, '') || '8619306210855';
  const whatsappUrl = `https://wa.me/${phoneDigits}`;

  const { data: captcha } = useQuery({
    queryKey: ['turnstile', 'public-config'],
    queryFn: () => TurnstileService.getPublicConfig(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const [formData, setFormData] = useState<ContactCreateRequest>({
    name: '',
    email: '',
    phone: '',
    order_number: '',
    subject: '',
    message: '',
    inquiry_type: 'order',
  });
  const [captchaToken, setCaptchaToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const widgetRef = useRef<TurnstileWidgetHandle>(null);

  const captchaEnabled = Boolean(captcha?.enabled && captcha.site_key);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const email = params.get('email') || '';
    const order = params.get('order') || params.get('order_number') || '';
    const rawType = (params.get('inquiry_type') || '').toLowerCase();
    const allowed: ContactInquiryType[] = [
      'general',
      'order',
      'warranty',
      'parts',
      'technical',
      'wholesale',
      'support',
      'repair',
      'quote',
    ];
    const nextType = allowed.includes(rawType as ContactInquiryType)
      ? (rawType as ContactInquiryType)
      : undefined;
    if (email || order || nextType) {
      setFormData((prev) => ({
        ...prev,
        ...(email ? { email } : {}),
        ...(order ? { order_number: order } : {}),
        ...(nextType ? { inquiry_type: nextType } : {}),
      }));
    }
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (captchaEnabled && !captchaToken) {
      toast.error('Please complete the human verification check.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await ContactService.submitContact({
        ...formData,
        turnstile_token: captchaToken || undefined,
      });
      toast.success(res.message || t('contact.success'));
      setSubmittedId(res.id || 0);
      setFormData({
        name: '',
        email: '',
        phone: '',
        order_number: '',
        subject: '',
        message: '',
        inquiry_type: 'order',
      });
      setCaptchaToken('');
      widgetRef.current?.reset();
    } catch (error: unknown) {
      toast.error(error instanceof Error && error.message ? error.message : t('contact.error'));
      widgetRef.current?.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                ...contactPageSchema,
                mainEntity: {
                  ...contactPageSchema.mainEntity,
                  telephone: supportPhone,
                  email: supportEmail,
                },
                url: `${siteUrl}${href('/contact')}`,
              },
              {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: t('common.home'), item: `${siteUrl}${href('/')}` },
                  { '@type': 'ListItem', position: 2, name: t('nav.contact'), item: `${siteUrl}${href('/contact')}` },
                ],
              },
            ],
          }).replace(/</g, '\\u003c'),
        }}
      />

      <main className="min-h-screen bg-[var(--site-cream)]">
        {/* Warm Branded Hero */}
        <section className="kv-dots border-b-2 border-[var(--site-ink)] bg-gradient-to-b from-[#fffaf0] to-[var(--site-cream)]">
          <div className="mx-auto max-w-6xl px-4 py-10 text-center sm:px-6 sm:py-14 lg:px-8">
            <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
              Kavten Customer &amp; Builder Support
            </span>
            <h1 className="kv-display mt-3 text-3xl font-extrabold text-[var(--site-ink)] sm:text-5xl">
              {text('heroTitle') || 'Contact Us'}
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
              Questions about an order, spare parts compatibility, warranty RMA, or wholesale? Our team replies within 24 hours on business days.
            </p>

            {/* 4 Direct Contact Channel Cards: clear Service vs Sales routing */}
            <div className="mx-auto mt-8 grid max-w-5xl gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
              <a
                href="mailto:service@kavten.com"
                className="group rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)] transition hover:-translate-y-0.5 sm:p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <EnvelopeIcon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-blue-700">
                  After-Sales &amp; Tech Support
                </p>
                <p className="mt-0.5 break-all text-sm font-extrabold text-[var(--site-ink)] group-hover:text-blue-700">
                  service@kavten.com
                </p>
                <p className="mt-1 text-xs text-slate-600">Shipping, manuals, tuning, warranty &amp; RMA returns</p>
              </a>

              <a
                href={`mailto:${supportEmail}`}
                className="group rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)] transition hover:-translate-y-0.5 sm:p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--site-primary-soft)] text-[var(--site-primary)]">
                  <EnvelopeIcon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                  Pre-Sales &amp; Wholesale
                </p>
                <p className="mt-0.5 break-all text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                  {supportEmail}
                </p>
                <p className="mt-1 text-xs text-slate-600">Order quotes, bulk / STEM kits &amp; partnerships</p>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)] transition hover:-translate-y-0.5 sm:p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100 text-green-700">
                  <PhoneIcon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  WhatsApp &amp; Phone
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--site-ink)] group-hover:text-green-700 sm:text-base">
                  {supportPhone}
                </p>
                <p className="mt-1 text-xs text-slate-600">Tap to chat directly on WhatsApp →</p>
              </a>

              <Link
                href="/forum"
                className="group rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)] transition hover:-translate-y-0.5 sm:p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fef3c7] text-[#b45309]">
                  <ChatBubbleLeftRightIcon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Builder Community
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)] sm:text-base">
                  Model Engine Forum
                </p>
                <p className="mt-1 text-xs text-slate-600">Tuning, break-in &amp; build Q&amp;A →</p>
              </Link>
            </div>
          </div>
        </section>

        {/* Main Form + Self-Service Sidebar */}
        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[1.45fr_0.85fr] lg:items-start">
            {/* Contact Form Card */}
            <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-8">
              {submittedId !== null ? (
                <div className="py-6 text-center">
                  <CheckCircleIcon className="mx-auto h-14 w-14 text-green-600" />
                  <h2 className="kv-display mt-3 text-2xl font-extrabold text-[var(--site-ink)]">
                    Message Received!
                  </h2>
                  {submittedId > 0 && (
                    <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Reference #{submittedId}
                    </p>
                  )}
                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
                    Thank you for reaching out. Our support team will reply to your email within 24 hours on business days. For urgent shipping or RMA photos, you can also message us on WhatsApp at <strong>{supportPhone}</strong>.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSubmittedId(null)}
                      className="kv-btn kv-btn-red kv-btn-sm"
                    >
                      Send Another Message
                    </button>
                    <Link href={href('/track-order')} className="site-secondary-action px-4 py-2 text-xs font-bold">
                      Track an Order
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="kv-display text-2xl font-extrabold text-[var(--site-ink)]">
                    {text('formTitle') || 'Send Us a Message'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Include your Order Number or Product SKU if applicable so we can look up details right away.
                  </p>

                  {formData.inquiry_type === 'warranty' && (
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#f59e0b]/40 bg-[#fffaf0] p-3.5 text-xs leading-relaxed text-slate-700">
                      <InformationCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                      <div>
                        <strong className="text-slate-950">RMA &amp; Warranty Tip:</strong> Please include your Order Number and Product SKU below. If you have photos or a short video showing the issue, you can attach a link here or email them directly to{' '}
                        <a href={`mailto:${supportEmail}`} className="font-bold text-[var(--site-primary)] underline">
                          {supportEmail}
                        </a>{' '}
                        for faster resolution.
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="name" className="mb-1.5 block text-xs font-bold text-slate-700">
                          Your Name *
                        </label>
                        <input
                          type="text"
                          id="name"
                          name="name"
                          required
                          maxLength={100}
                          value={formData.name}
                          onChange={handleChange}
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                          placeholder="e.g. Alex Mercer"
                        />
                      </div>

                      <div>
                        <label htmlFor="email" className="mb-1.5 block text-xs font-bold text-slate-700">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          id="email"
                          name="email"
                          required
                          maxLength={100}
                          value={formData.email}
                          onChange={handleChange}
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                          placeholder="you@example.com"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="inquiry_type" className="mb-1.5 block text-xs font-bold text-slate-700">
                          How Can We Help? *
                        </label>
                        <select
                          id="inquiry_type"
                          name="inquiry_type"
                          value={formData.inquiry_type}
                          onChange={handleChange}
                          className="site-select w-full px-3.5 py-2.5 text-sm"
                        >
                          {INQUIRY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="order_number" className="mb-1.5 block text-xs font-bold text-slate-700">
                          Order # or Product SKU <span className="font-normal text-slate-400">(optional)</span>
                        </label>
                        <input
                          type="text"
                          id="order_number"
                          name="order_number"
                          maxLength={80}
                          value={formData.order_number || ''}
                          onChange={handleChange}
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                          placeholder="e.g. ORD-2026... or FS-V800"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="subject" className="mb-1.5 block text-xs font-bold text-slate-700">
                          Subject *
                        </label>
                        <input
                          type="text"
                          id="subject"
                          name="subject"
                          required
                          maxLength={200}
                          value={formData.subject}
                          onChange={handleChange}
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                          placeholder="Brief summary of your question"
                        />
                      </div>

                      <div>
                        <label htmlFor="phone" className="mb-1.5 block text-xs font-bold text-slate-700">
                          Phone / WhatsApp <span className="font-normal text-slate-400">(optional)</span>
                        </label>
                        <input
                          type="tel"
                          id="phone"
                          name="phone"
                          maxLength={50}
                          value={formData.phone || ''}
                          onChange={handleChange}
                          className="site-input w-full px-3.5 py-2.5 text-sm"
                          placeholder="+1 555 123 4567"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="message" className="mb-1.5 block text-xs font-bold text-slate-700">
                        Message *
                      </label>
                      <textarea
                        id="message"
                        name="message"
                        required
                        rows={5}
                        maxLength={5000}
                        value={formData.message}
                        onChange={handleChange}
                        className="site-input w-full px-3.5 py-2.5 text-sm"
                        placeholder="Tell us what happened, which engine or part you are asking about, or your shipping destination..."
                      />
                    </div>

                    {captchaEnabled && (
                      <TurnstileWidget
                        ref={widgetRef}
                        siteKey={captcha!.site_key}
                        language={locale}
                        onToken={setCaptchaToken}
                      />
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="kv-btn kv-btn-red w-full py-3.5 text-sm sm:text-base disabled:opacity-50"
                    >
                      {isSubmitting ? 'Sending Message…' : 'Send Message to Support'}
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* Right Sidebar: Hours + Self-Service Links */}
            <div className="space-y-5">
              <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[4px_4px_0_rgba(31,27,24,0.08)] sm:p-6">
                <h3 className="kv-display text-lg font-extrabold text-[var(--site-ink)]">
                  Support Hours &amp; Details
                </h3>
                <div className="mt-4 space-y-4 text-sm text-slate-700">
                  <div className="flex items-start gap-3">
                    <ClockIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                    <div>
                      <p className="font-bold text-slate-950">Response Schedule</p>
                      <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                        {text('hours') ||
                          'Monday – Friday: 9:00 AM – 6:00 PM (GMT+8)\nSaturday: 9:00 AM – 5:00 PM (GMT+8)\nSunday: Messages answered next business day'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <GlobeAltIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                    <div>
                      <p className="font-bold text-slate-950">Fulfillment &amp; Coverage</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {text('address') || 'Worldwide Tracked Dispatch from China Warehouse'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <PhoneIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                    <div>
                      <p className="font-bold text-slate-950">Direct Phone / WhatsApp</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        <a href={`tel:+${phoneDigits}`} className="font-semibold hover:text-[var(--site-primary)]">
                          {supportPhone}
                        </a>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#e3d7c3] bg-[#fffaf2] p-5 sm:p-6">
                <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">
                  Instant Self-Service
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Find answers faster before waiting for an email reply:
                </p>
                <ul className="mt-3.5 space-y-2 text-sm font-semibold">
                  {[
                    { href: '/track-order', label: 'Track Your Order or Parcel', Icon: TruckIcon },
                    { href: '/shipping-policy', label: 'Regional Delivery Times', Icon: GlobeAltIcon },
                    { href: '/returns', label: '30-Day Returns & RMA Steps', Icon: ArrowPathIcon },
                    { href: '/warranty-policy', label: 'Warranty & Replacement Parts', Icon: ShieldCheckIcon },
                    { href: '/faq', label: 'Browse All FAQs', Icon: QuestionMarkCircleIcon },
                  ].map(({ href: p, label, Icon }) => (
                    <li key={p}>
                      <Link
                        href={href(p)}
                        className="flex items-center gap-2.5 rounded-xl border border-transparent bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-[var(--site-ink)] hover:text-[var(--site-primary)]"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--site-primary)]" />
                        <span>{label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}

export default function ContactPageClient({ data }: { data: PageData }) {
  return <ContactContent data={data} />;
}
