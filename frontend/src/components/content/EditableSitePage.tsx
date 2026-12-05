import type { Metadata } from 'next';
import Link from 'next/link';
import axios from 'axios';
import { notFound } from 'next/navigation';
import {
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  LockClosedIcon,
  PhoneIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';
import PublicLayout from '@/components/layout/PublicLayout';
import MarkdownContent from '@/components/content/MarkdownContent';
import { SitePageService } from '@/services/site-page.service';
import { getSitePageDefault } from '@/lib/site-page-defaults';
import { buildStaticPageMetadata } from '@/lib/seo';
import { generateBreadcrumbSchema } from '@/lib/structured-data';
import { getSiteUrl } from '@/lib/url';
import { getLocalizedMetadataPaths } from '@/lib/i18n/server';
import { localizePublicPath, type PublicLocale } from '@/lib/i18n/config';
import { translatePublicMessage } from '@/lib/i18n/messages';

const POLICY_NAV = [
  { key: 'shipping-policy', href: '/shipping-policy', label: 'Shipping & Delivery', Icon: TruckIcon },
  { key: 'returns', href: '/returns', label: 'Returns & Refunds', Icon: ArrowPathIcon },
  { key: 'warranty-policy', href: '/warranty-policy', label: 'Warranty Policy', Icon: ShieldCheckIcon },
  { key: 'privacy', href: '/privacy', label: 'Privacy Policy', Icon: LockClosedIcon },
  { key: 'terms', href: '/terms', label: 'Terms of Service', Icon: DocumentTextIcon },
] as const;

const HELP_LINKS = [
  { href: '/faq', label: 'FAQ Help Center', Icon: QuestionMarkCircleIcon },
  { href: '/track-order', label: 'Track Your Order', Icon: TruckIcon },
  { href: '/contact', label: 'Contact Support', Icon: ChatBubbleLeftRightIcon },
] as const;

// The built-in default copy is only for pages the admin never customised (404).
// Outages throw, otherwise the ISR page would cache the default text over the
// admin's version.
export async function getEditablePage(pageKey: string) {
  try {
    return await SitePageService.getPublicPage(pageKey);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      if (status === 410) return null;
      if (status === 404) return getSitePageDefault(pageKey);
      if (process.env.NEXT_PHASE === 'phase-production-build') return getSitePageDefault(pageKey);
      throw error;
    }
    return getSitePageDefault(pageKey);
  }
}

export async function buildEditablePageMetadata(pageKey: string, locale: PublicLocale): Promise<Metadata> {
  const page = await getEditablePage(pageKey);
  if (!page) return { robots: { index: false, follow: false } };
  const metadata = buildStaticPageMetadata(
    `/${pageKey}`,
    'meta_title' in page && page.meta_title ? page.meta_title : page.title,
    'meta_description' in page && page.meta_description ? page.meta_description : page.summary,
    'meta_keywords' in page ? page.meta_keywords : undefined
  );
  const { canonical, languages } = await getLocalizedMetadataPaths(locale, `/${pageKey}`);
  return {
    ...metadata,
    alternates: { canonical, languages },
    openGraph: metadata.openGraph ? { ...metadata.openGraph, url: canonical } : undefined,
  };
}

export default async function EditableSitePage({ pageKey, locale }: { pageKey: string; locale: PublicLocale }) {
  const page = await getEditablePage(pageKey);
  if (!page) notFound();
  const updatedAt = 'updated_at' in page ? page.updated_at : undefined;
  const baseUrl = getSiteUrl();
  const pageUrl = `${baseUrl}${localizePublicPath(`/${pageKey}`, locale)}`;
  const href = (p: string) => localizePublicPath(p, locale);

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      generateBreadcrumbSchema([
        { name: translatePublicMessage(locale, 'common.home'), url: `${baseUrl}${href('/')}` },
        { name: page.title, url: pageUrl },
      ]),
      {
        '@type': 'WebPage',
        '@id': pageUrl,
        url: pageUrl,
        name: page.title,
        description: page.summary || undefined,
        inLanguage: locale,
        ...(updatedAt ? { dateModified: new Date(updatedAt).toISOString() } : {}),
        isPartOf: { '@type': 'WebSite', name: 'Kavten', url: baseUrl },
      },
    ],
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
      />
      <main className="min-h-screen bg-[var(--site-cream)]">
        {/* Branded Warm Editorial Header */}
        <section className="kv-dots border-b-2 border-[var(--site-ink)] bg-gradient-to-b from-[#fffaf0] to-[var(--site-cream)]">
          <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
            <nav className="mb-4 flex items-center gap-2 text-xs font-semibold text-[var(--site-muted)] sm:text-sm" aria-label="Breadcrumb">
              <Link href={href('/')} className="hover:text-[var(--site-primary)]">
                {translatePublicMessage(locale, 'common.home')}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--site-ink)]">{page.title}</span>
            </nav>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                Kavten Store Policy
              </span>
              {updatedAt && (
                <span className="text-xs font-medium text-[var(--site-muted)]">
                  {translatePublicMessage(locale, 'common.lastUpdated', {
                    date: new Date(updatedAt).toLocaleDateString(locale === 'zh' ? 'zh-CN' : locale, {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    }),
                  })}
                </span>
              )}
            </div>
            <h1 className="kv-display mt-3 text-3xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-4xl lg:text-5xl">
              {page.title}
            </h1>
            {page.summary && (
              <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--site-muted)] sm:text-lg">
                {page.summary}
              </p>
            )}

            {/* Mobile Quick-Switch Policy Pills */}
            <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
              {POLICY_NAV.map((item) => {
                const active = item.key === pageKey;
                return (
                  <Link
                    key={item.key}
                    href={href(item.href)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[var(--site-ink)] text-white'
                        : 'border border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main Content + Desktop Sticky Sidebar */}
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
            {/* Desktop Sticky Navigation & Support Sidebar */}
            <aside className="hidden space-y-5 lg:sticky lg:top-24 lg:block">
              <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[4px_4px_0_rgba(31,27,24,0.08)]">
                <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                  Policies &amp; Legal
                </p>
                <ul className="space-y-1">
                  {POLICY_NAV.map(({ key, href: p, label, Icon }) => {
                    const active = key === pageKey;
                    return (
                      <li key={key}>
                        <Link
                          href={href(p)}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
                            active
                              ? 'bg-[var(--site-ink)] text-white'
                              : 'text-slate-700 hover:bg-[var(--site-cream)] hover:text-[var(--site-ink)]'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[var(--site-primary)]'}`} />
                          <span>{label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-4 border-t border-[#efe5d5] pt-4">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                    Quick Self-Service
                  </p>
                  <ul className="space-y-1">
                    {HELP_LINKS.map(({ href: p, label, Icon }) => (
                      <li key={p}>
                        <Link
                          href={href(p)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[var(--site-cream)] hover:text-[var(--site-primary)]"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>{label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-[#e3d7c3] bg-[#fffaf2] p-4 text-sm">
                <p className="font-extrabold text-[var(--site-ink)]">Need help with an order?</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Our support team replies within 24 hours on business days.
                </p>
                <div className="mt-3 space-y-2 text-xs font-semibold">
                  <a href="mailto:sales@kavten.com" className="flex items-center gap-2 text-[var(--site-ink)] hover:text-[var(--site-primary)]">
                    <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                    sales@kavten.com
                  </a>
                  <a
                    href="https://wa.me/8619306210855"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                  >
                    <PhoneIcon className="h-4 w-4 text-[var(--site-primary)]" />
                    WhatsApp +86 193 0621 0855
                  </a>
                </div>
              </div>
            </aside>

            {/* Policy Document Body */}
            <div className="space-y-6">
              <article className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-8 lg:p-10">
                <MarkdownContent content={page.content} minHeadingLevel={2} className="text-[15px] sm:text-base" />
              </article>

              {/* Bottom Support CTA Card */}
              <div className="rounded-2xl border-2 border-[#e3d7c3] bg-white p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--site-ink)] sm:text-lg">
                      Still have questions about this policy?
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                      Reach out via email at <strong>sales@kavten.com</strong> or WhatsApp <strong>+86 193 0621 0855</strong> with your order number or product SKU.
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={href('/contact')} className="kv-btn kv-btn-red kv-btn-sm">
                      Contact Support
                    </Link>
                    <Link href={href('/track-order')} className="site-secondary-action px-4 py-2 text-xs font-bold">
                      Track Order
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </PublicLayout>
  );
}
