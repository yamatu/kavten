import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  BoltIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import PublicLayout from '@/components/layout/PublicLayout';
import { brandToSlug, getRelatedGuidesForContext } from '@/lib/brands';
import { DEFAULT_OG_IMAGES, SITE_NAME } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import { formatCurrency } from '@/lib/utils';
import { localizePublicPath } from '@/lib/i18n/config';
import { getLocalizedMetadataPaths, resolveRouteLocale } from '@/lib/i18n/server';
import { getPublicManualBySlugServer } from '@/services/manual.server';

export const revalidate = 600;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function docTypeMeta(docType: string): { label: string; tone: string } {
  switch (docType) {
    case 'wiring':
      return { label: 'Wiring Diagram', tone: 'bg-amber-50 text-amber-900 border-amber-200' };
    case 'base':
      return { label: 'Base & Stand Guide', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' };
    case 'vehicle':
      return { label: 'Chassis Manual', tone: 'bg-sky-50 text-sky-900 border-sky-200' };
    default:
      return { label: 'Operating Manual', tone: 'bg-rose-50 text-rose-900 border-rose-200' };
  }
}

function fuelTypeLabel(fuelType: string): string {
  switch (fuelType) {
    case 'gasoline':
      return 'Gasoline (92# + 2T Oil)';
    case 'nitro':
      return 'Nitro / Methanol (20–25%)';
    case 'rotary':
      return 'Wankel Rotary';
    case 'electric':
      return 'Electric Metal / Jet Kit';
    case 'steam':
      return 'Live Steam & Boiler';
    case 'stirling':
      return 'Stirling / Vacuum Engine';
    case 'accessory':
      return 'Starter / Wiring / Base';
    default:
      return fuelType ? fuelType.toUpperCase() : 'Model Engine';
  }
}

function formatSpecLabel(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const locale = await resolveRouteLocale(params);
  const detail = await getPublicManualBySlugServer(slug);
  if (!detail?.manual) {
    return {
      title: 'Manual Not Found',
      robots: { index: false, follow: false },
    };
  }

  const m = detail.manual;
  const { canonical, languages } = await getLocalizedMetadataPaths(locale, `/manuals/${m.slug}`);
  const langLabel = m.language === 'CN' ? 'Chinese PDF' : 'English PDF';
  const pageTitle = `${m.title} (${langLabel} Download)`;
  const description =
    m.summary?.trim() ||
    `Download the official ${m.brand} ${m.model_code} PDF manual${m.pages > 0 ? ` (${m.pages} pages)` : ''} — assembly steps, wiring, fuel mix, and parts list at Kavten.`;

  return {
    title: pageTitle,
    description,
    keywords: [
      `${m.brand} ${m.model_code} manual`,
      `${m.model_code} PDF`,
      `${m.model_code} wiring diagram`,
      `${m.brand} engine manual download`,
      m.aliases || '',
    ]
      .filter(Boolean)
      .join(', '),
    alternates: { canonical, languages },
    openGraph: {
      title: `${pageTitle} | ${SITE_NAME}`,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: 'article',
      images: DEFAULT_OG_IMAGES,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${pageTitle} | ${SITE_NAME}`,
      description,
      images: DEFAULT_OG_IMAGES.map((img) => img.url),
    },
  };
}

export default async function ManualDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await params;
  const locale = await resolveRouteLocale(params);
  const detail = await getPublicManualBySlugServer(slug);

  if (!detail?.manual) {
    notFound();
  }

  const { manual, related } = detail;
  const href = (p: string) => localizePublicPath(p, locale);
  const baseUrl = getSiteUrl();
  const pageUrl = `${baseUrl}/manuals/${manual.slug}`;
  const pdfUrl = manual.file_url?.startsWith('http') ? manual.file_url : `${baseUrl}${manual.file_url}`;
  const brandSlug = brandToSlug(manual.brand);
  const badge = docTypeMeta(manual.doc_type);
  const sizeStr = formatBytes(manual.file_size_bytes);
  const specEntries = Object.entries(manual.key_specs || {}).filter(([, v]) => Boolean(v));
  const products = Array.isArray(manual.products) ? manual.products : [];
  const guides = getRelatedGuidesForContext(
    `${manual.brand} ${manual.model_code} ${manual.model_group} ${manual.fuel_type} ${manual.doc_type} ${manual.aliases || ''} ${manual.title}`,
    3,
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['TechArticle', 'DigitalDocument'],
        '@id': `${pageUrl}#document`,
        headline: manual.title,
        name: manual.title,
        description: manual.summary,
        url: pageUrl,
        contentUrl: pdfUrl,
        encodingFormat: 'application/pdf',
        inLanguage: manual.language === 'CN' ? 'zh-CN' : 'en',
        ...(manual.pages > 0 ? { numberOfPages: manual.pages } : {}),
        isAccessibleForFree: true,
        about: {
          '@type': 'Thing',
          name: `${manual.brand} ${manual.model_code}`,
        },
        author: {
          '@type': 'Brand',
          name: manual.brand,
          url: `${baseUrl}/brands/${brandSlug}`,
        },
        publisher: {
          '@type': 'Organization',
          '@id': `${baseUrl}/#organization`,
          name: SITE_NAME,
          url: baseUrl,
        },
        isPartOf: {
          '@id': `${baseUrl}/manuals#webpage`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'PDF Manuals', item: `${baseUrl}/manuals` },
          { '@type': 'ListItem', position: 3, name: `${manual.brand} ${manual.model_code}`, item: pageUrl },
        ],
      },
      ...(products.length > 0
        ? [
            {
              '@type': 'ItemList',
              name: `Compatible ${manual.brand} ${manual.model_code} Engines & Kits`,
              numberOfItems: products.length,
              itemListElement: products.map((prod, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: prod.name,
                url: `${baseUrl}/products/${prod.slug}`,
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="bg-[var(--site-bg)] pb-16">
        {/* Top Breadcrumb + Hero */}
        <section className="border-b border-[#e5d9c6] bg-gradient-to-b from-[#fdf9f2] to-[#f8f1e5] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="kv-container">
            <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--site-muted)]">
              <Link href={href('/')} className="hover:text-[var(--site-ink)]">
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <Link href={href('/manuals')} className="hover:text-[var(--site-ink)]">
                PDF Manuals
              </Link>
              <span aria-hidden="true">/</span>
              <Link href={href(`/brands/${brandSlug}`)} className="hover:text-[var(--site-ink)]">
                {manual.brand}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--site-ink)]">{manual.model_code}</span>
            </nav>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_0.9fr] lg:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={href(`/brands/${brandSlug}`)}
                    className="rounded-md bg-[var(--site-ink)] px-2.5 py-1 font-mono text-[11px] font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[var(--site-primary)]"
                  >
                    {manual.brand}
                  </Link>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.tone}`}>
                    {badge.label}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      manual.language === 'CN'
                        ? 'border-stone-200 bg-stone-100 text-stone-700'
                        : 'border-blue-200 bg-blue-50 text-blue-900'
                    }`}
                  >
                    {manual.language === 'CN' ? '中文 CN Edition' : 'English EN Edition'}
                  </span>
                </div>

                <h1 className="kv-display mt-3 text-2xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-4xl">
                  {manual.title}
                </h1>

                {manual.summary ? (
                  <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
                    {manual.summary}
                  </p>
                ) : null}

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a
                    href={manual.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-ink)] px-5 py-3 text-sm font-extrabold text-white shadow-[3px_3px_0_var(--site-primary)] transition-all hover:bg-[var(--site-primary)] hover:border-[var(--site-primary)]"
                  >
                    <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Open PDF in Browser</span>
                  </a>
                  <a
                    href={manual.download_url}
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-[var(--site-ink)] bg-white px-5 py-3 text-sm font-extrabold text-[var(--site-ink)] transition-colors hover:bg-[#fbf5ea]"
                  >
                    <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Download PDF{sizeStr ? ` (${sizeStr})` : ''}</span>
                  </a>
                </div>
              </div>

              {/* Quick Document Spec Card */}
              <div className="rounded-2xl border-2 border-[var(--site-ink)]/15 bg-white p-5 shadow-[0_10px_28px_-20px_rgba(31,27,24,0.28)]">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                  Document Quick Facts
                </h2>
                <dl className="mt-3 divide-y divide-[#f0e7d8] text-sm">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--site-muted)]">Model Code</dt>
                    <dd className="font-mono font-bold text-[var(--site-ink)]">{manual.model_code}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--site-muted)]">Brand</dt>
                    <dd className="font-bold text-[var(--site-ink)]">
                      <Link href={href(`/brands/${brandSlug}`)} className="text-[var(--site-primary)] hover:underline">
                        {manual.brand}
                      </Link>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--site-muted)]">Engine / Category</dt>
                    <dd className="font-semibold text-[var(--site-ink)] text-right">{fuelTypeLabel(manual.fuel_type)}</dd>
                  </div>
                  {manual.pages > 0 ? (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[var(--site-muted)]">Pages</dt>
                      <dd className="font-mono font-semibold text-[var(--site-ink)]">{manual.pages} pages</dd>
                    </div>
                  ) : null}
                  {sizeStr ? (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[var(--site-muted)]">File Size</dt>
                      <dd className="font-mono font-semibold text-[var(--site-ink)]">{sizeStr} (PDF)</dd>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--site-muted)]">Access</dt>
                    <dd className="font-semibold text-emerald-700">Free · Direct Download</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        <div className="kv-container mt-10 space-y-10 px-4 sm:px-6 lg:px-8">
          {/* Technical Specifications extracted from Factory Manual */}
          {specEntries.length > 0 ? (
            <section>
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                Key Specifications ({manual.model_code})
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {specEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-xl border border-[#e5d8c4] bg-white px-4 py-3.5 shadow-[0_4px_14px_-12px_rgba(31,27,24,0.2)]"
                  >
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                      {formatSpecLabel(k)}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[var(--site-ink)]">{v}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Compatible Engines & Spare Parts */}
          {products.length > 0 ? (
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                    Compatible {manual.brand} {manual.model_code} Engines &amp; Kits in Store
                  </h2>
                  <p className="mt-1 text-xs text-[var(--site-muted)] sm:text-sm">
                    Official PDF download links are automatically emailed when you order any matched kit below.
                  </p>
                </div>
                <Link
                  href={href(`/brands/${brandSlug}`)}
                  className="text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm"
                >
                  Shop all {manual.brand} &rarr;
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((prod) => (
                  <Link
                    key={prod.id}
                    href={href(`/products/${prod.slug}`)}
                    className="group flex items-center gap-3.5 rounded-2xl border border-[#e4d7c3] bg-white p-3.5 transition-all hover:border-[var(--site-primary)] hover:shadow-md"
                  >
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#eee4d3] bg-[#faf5ec]">
                      {prod.image_url ? (
                        <Image
                          src={prod.image_url}
                          alt={prod.name}
                          fill
                          sizes="80px"
                          className="object-contain p-1.5 transition-transform group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--site-muted)]">
                          <WrenchScrewdriverIcon className="h-7 w-7" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                        {prod.brand || manual.brand} · {prod.sku}
                      </p>
                      <h3 className="mt-0.5 line-clamp-2 text-sm font-bold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                        {prod.name}
                      </h3>
                      {prod.price > 0 ? (
                        <p className="mt-1 font-mono text-sm font-extrabold text-[var(--site-primary)]">
                          {formatCurrency(prod.price)}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {/* Other Editions & Related Wiring Diagrams */}
          {related.length > 0 ? (
            <section>
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                Other Editions &amp; Related Diagrams for {manual.model_group || manual.model_code}
              </h2>
              <div className="mt-4 overflow-hidden rounded-2xl border border-[#e4d7c3] bg-white">
                <ul className="divide-y divide-[#eee5d6]">
                  {related.map((rel) => {
                    const rBadge = docTypeMeta(rel.doc_type);
                    const isWiring = rel.doc_type === 'wiring';
                    const rMeta = [rel.pages > 0 ? `${rel.pages}p` : '', formatBytes(rel.file_size_bytes)]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li
                        key={rel.id}
                        className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#fdfaf4] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e4d6bf] bg-[#fbf7f0] text-[var(--site-primary)]">
                            {isWiring ? (
                              <BoltIcon className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <Link
                              href={href(`/manuals/${rel.slug}`)}
                              className="block text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)] hover:underline"
                            >
                              {rel.title}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${rBadge.tone}`}>
                                {rBadge.label}
                              </span>
                              <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                                {rel.language === 'CN' ? '中文 CN' : 'English EN'}
                              </span>
                              {rMeta ? <span className="font-mono text-[var(--site-muted)]">{rMeta}</span> : null}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
                          <Link
                            href={href(`/manuals/${rel.slug}`)}
                            className="rounded-lg border border-[#d6c7b0] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                          >
                            Details
                          </Link>
                          <a
                            href={rel.preview_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-[var(--site-ink)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--site-primary)]"
                          >
                            View PDF
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          ) : null}

          {/* Related Technical Guides */}
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                Step-by-Step Workshop Guides
              </h2>
              <Link href={href('/blog')} className="text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm">
                All technical guides &rarr;
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {guides.map((g) => (
                <Link
                  key={g.slug}
                  href={href(`/blog/${g.slug}`)}
                  className="group flex flex-col justify-between rounded-2xl border border-[#e4d7c3] bg-white p-5 transition-all hover:border-[var(--site-primary)] hover:shadow-md"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
                      <BookOpenIcon className="h-3 w-3" aria-hidden="true" />
                      {g.badge}
                    </span>
                    <h3 className="mt-2.5 text-sm font-bold leading-snug text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                      {g.title}
                    </h3>
                  </div>
                  <span className="mt-4 text-xs font-extrabold text-[var(--site-primary)]">
                    Read guide &rarr;
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Back / Community CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e3d5bf] bg-white px-5 py-4">
            <Link
              href={href('/manuals')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
            >
              <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
              <span>Back to full PDF manuals library</span>
            </Link>
            <Link
              href={href('/forum')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#fff5f5] px-4 py-2 text-xs font-extrabold text-[var(--site-primary)] hover:bg-rose-100"
            >
              <ChatBubbleLeftRightIcon className="h-4 w-4" aria-hidden="true" />
              <span>Need help with {manual.model_code}? Ask the Kavten Forum &rarr;</span>
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
