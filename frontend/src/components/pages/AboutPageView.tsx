import Image from 'next/image';
import Link from 'next/link';
import {
  AcademicCapIcon,
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
  CheckBadgeIcon,
  CubeIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  PhoneIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import { BrandMarquee } from '@/components/store/home/HomeExtras';
import { getSiteUrl } from '@/lib/url';
import { generateBreadcrumbSchema } from '@/lib/structured-data';
import { localizePublicPath, type PublicLocale } from '@/lib/i18n/config';
import { translatePublicMessage } from '@/lib/i18n/messages';
import { getStoreCategoryTree } from '@/services/storefront.server';
import { STORE_CATEGORIES, categoryHref, categoryLabelKey } from '@/lib/store-catalog';
import CategoryIcon from '@/components/store/CategoryIcon';
import { createPageText, type PageData } from '@/lib/page-content';
import { ABOUT_PAGE_SCHEMA } from '@/lib/page-content-schema';

export const ABOUT_DESCRIPTION =
  'Kavten is an international hobby store for working miniature engines, Stirling & steam models, RC vehicles, 3D metal DIY kits, and genuine spare parts—shipped worldwide with pre-shipment inspection.';

const isExternal = (src: string) => /^https?:\/\//i.test(src);

const DEFAULT_STORY_TITLE = 'Built for Makers, Collectors & Mechanical Minds';
const DEFAULT_STORY_TEXT =
  'Kavten was created for people who would rather hear a miniature V8 come alive on a workbench than stare at a static plastic ornament.\n\nWe curate working internal combustion engines, Stirling heat engines, live steam boilers, RC models, and precision CNC metal assembly kits from respected hobby manufacturers—paired with genuine replacement parts, protective international packaging, and an active builder community where you can share builds and get real tuning advice.';

const SIX_PILLARS = [
  {
    Icon: CheckBadgeIcon,
    title: 'Curated Working Brands',
    text: 'Genuine kits and engines from TOYAN, TECHING, CISON, ENJOMOR, RETROL, SEMTO and more—no mystery knock-offs.',
  },
  {
    Icon: ShieldCheckIcon,
    title: 'Pre-Shipment QC Inspection',
    text: 'Orders are checked and foam-packed at our warehouse in China before export dispatch so delicate metal parts arrive intact.',
  },
  {
    Icon: WrenchScrewdriverIcon,
    title: 'Genuine Spare Parts & Support',
    text: 'Starters, glow plugs, gaskets, ignition kits, and replacement hardware matched to the engines we carry—backed by 24h weekday support.',
  },
  {
    Icon: GlobeAltIcon,
    title: 'Tracked Worldwide Delivery',
    text: 'Reliable international tracked shipping to the US, UK, Europe, Canada, Australia, Japan, and worldwide—typically 3–14 business days to major routes.',
  },
  {
    Icon: ChatBubbleLeftRightIcon,
    title: 'Verified Builder Community',
    text: 'Every product connects straight to its own Model Engine Forum discussion board and Verified-Buyer-only review system.',
  },
  {
    Icon: ArrowPathIcon,
    title: '30-Day Return & RMA Protection',
    text: '7-day arrival inspection, clear 30-day RMA returns for unused items in original packaging, and responsive warranty spare-part support.',
  },
];

export default async function AboutPageView({ locale, data }: { locale: PublicLocale; data: PageData }) {
  const baseUrl = getSiteUrl();
  const t = (key: string, vars?: Record<string, string | number>) => translatePublicMessage(locale, key, vars);
  const text = createPageText(ABOUT_PAGE_SCHEMA, data, locale, (key) => translatePublicMessage(locale, key));
  const href = (path: string) => localizePublicPath(path, locale);
  const tree = await getStoreCategoryTree();
  const bySlug = new Map(tree.map((node) => [node.slug, node]));
  const total = tree.reduce((sum, node) => sum + (node.product_count || 0), 0);
  const heroImage = text('heroImage');
  const storyTitle = text('storyTitle') || DEFAULT_STORY_TITLE;
  const storyText = text('storyText') || DEFAULT_STORY_TEXT;
  const storyImage = text('storyImage');

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        name: text('heroTitle'),
        description: ABOUT_DESCRIPTION,
        url: `${baseUrl}${href('/about')}`,
        mainEntity: {
          '@type': 'Organization',
          '@id': `${baseUrl}/#organization`,
          name: 'Kavten',
          url: baseUrl,
          email: 'sales@kavten.com',
          telephone: '+86-19306210855',
        },
      },
      generateBreadcrumbSchema([
        { name: t('common.home'), url: `${baseUrl}${href('/')}` },
        { name: t('nav.about'), url: `${baseUrl}${href('/about')}` },
      ]),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
      />

      {/* Hero Section */}
      <section className="kv-dots border-b-2 border-[var(--site-ink)] bg-[var(--site-cream)]">
        <div className="kv-container grid items-center gap-8 py-12 lg:grid-cols-[1.2fr_0.8fr] lg:gap-12 lg:py-18">
          <div>
            <span className="kv-kicker">{text('heroKicker')}</span>
            <h1 className="kv-display mt-4 text-4xl font-extrabold leading-[1.05] text-[var(--site-ink)] sm:text-5xl lg:text-6xl">
              {text('heroTitle')}
            </h1>
            <p className="mt-4 max-w-xl text-lg font-bold text-[var(--site-ink)] sm:text-xl">
              {text('heroSubtitle')}
            </p>
            <p className="mt-3 max-w-xl whitespace-pre-line text-base leading-7 text-[var(--site-muted)] sm:text-lg sm:leading-8">
              {text('heroText')}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={href('/products')} className="kv-btn kv-btn-red">
                {t('store.hero.cta')} →
              </Link>
              <Link href="/forum" className="kv-btn kv-btn-white">
                Explore Model Engine Forum
              </Link>
            </div>
          </div>

          <div className="kv-card flex flex-col items-center gap-5 bg-white p-6 sm:p-8">
            <div className="relative aspect-[16/10] w-full max-w-sm">
              <Image
                src={heroImage}
                alt={text('heroTitle')}
                fill
                sizes="(min-width: 1024px) 380px, 90vw"
                className="object-contain"
                priority
                unoptimized={isExternal(heroImage)}
              />
            </div>
            <div className="grid w-full grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-yellow)] p-2.5 sm:p-3">
                <div className="kv-display text-2xl font-extrabold sm:text-3xl">
                  {total > 0 ? total.toLocaleString('en-US') : '1,500'}+
                </div>
                <div className="text-[11px] font-bold sm:text-xs">{t('store.hero.stat1')}</div>
              </div>
              <div className="rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-primary-soft)] p-2.5 sm:p-3">
                <div className="kv-display text-2xl font-extrabold sm:text-3xl">{STORE_CATEGORIES.length}</div>
                <div className="text-[11px] font-bold sm:text-xs">{t('store.hero.stat2')}</div>
              </div>
              <div className="rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-cream)] p-2.5 sm:p-3">
                <div className="kv-display text-2xl font-extrabold sm:text-3xl">24h</div>
                <div className="text-[11px] font-bold sm:text-xs">Support Reply</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <BrandMarquee t={t} href={href} />

      {/* Our Story & How We Work */}
      <section className="bg-[var(--site-cream)] py-14 sm:py-16">
        <div className="kv-container">
          <div className={`grid items-center gap-8 lg:gap-12 ${storyImage ? 'lg:grid-cols-2' : 'lg:grid-cols-[1.25fr_0.75fr]'}`}>
            <div>
              <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                Our Story
              </span>
              <h2 className="kv-display mt-3 text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl">
                {storyTitle}
              </h2>
              <p className="mt-4 whitespace-pre-line text-base leading-8 text-slate-700 sm:text-lg">
                {storyText}
              </p>
            </div>

            {storyImage ? (
              <div className="kv-card relative aspect-[4/3] overflow-hidden">
                <Image
                  src={storyImage}
                  alt={storyTitle}
                  fill
                  sizes="(min-width: 1024px) 45vw, 90vw"
                  className="object-cover"
                  unoptimized={isExternal(storyImage)}
                />
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-6 shadow-[5px_5px_0_rgba(31,27,24,0.08)]">
                <h3 className="kv-display text-lg font-extrabold text-[var(--site-ink)]">
                  From Warehouse Bench to Your Desk
                </h3>
                <ol className="mt-4 space-y-3.5 text-sm">
                  {[
                    ['01', 'Factory-Direct Sourcing', 'Working directly with leading miniature engine & metal kit makers for genuine stock and spare parts.'],
                    ['02', 'Pre-Shipment Inspection', 'Every order is verified for version/SKU accuracy and packed in protective export foam (1–3 business days).'],
                    ['03', 'Tracked Global Delivery', 'Dispatched worldwide with end-to-end tracking updates and transparent regional delivery times.'],
                    ['04', 'Ongoing Builder Support', 'Post-purchase technical help, RMA warranty support, and our open Model Engine Forum.'],
                  ].map(([step, heading, desc]) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--site-primary)] text-xs font-extrabold text-white">
                        {step}
                      </span>
                      <div>
                        <p className="font-bold text-slate-950">{heading}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{desc}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Why Choose Kavten — 6 Pillars */}
      <section className="border-y border-[#ebe1d1] bg-white py-14 sm:py-16">
        <div className="kv-container">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-[var(--site-cream)] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
              Why Builders Choose Kavten
            </span>
            <h2 className="kv-display mt-3 text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl">
              {text('whyTitle') || 'Honest hardware, backed by real support'}
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SIX_PILLARS.map(({ Icon, title, text: desc }) => (
              <div
                key={title}
                className="rounded-2xl border-2 border-[#e7dcc9] bg-[#fffdf9] p-5 transition hover:border-[var(--site-ink)]"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e3d7c3] bg-white text-[var(--site-primary)]">
                  <Icon className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-base font-extrabold text-[var(--site-ink)]">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Explore Categories */}
      <section className="bg-[var(--site-cream)] py-14 sm:py-16">
        <div className="kv-container">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="kv-display text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl">
                {text('catsTitle')}
              </h2>
              <p className="mt-2 max-w-xl whitespace-pre-line text-sm text-[var(--site-muted)] sm:text-base">
                {text('catsText')}
              </p>
            </div>
            <Link href={href('/products')} className="text-sm font-extrabold text-[var(--site-primary)] hover:underline">
              Browse all products →
            </Link>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STORE_CATEGORIES.map((category) => (
              <Link
                key={category.slug}
                href={href(categoryHref(category.slug))}
                className="kv-card flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5"
                style={{ background: category.tone }}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--site-ink)]/80 bg-white text-[var(--site-primary)]">
                  <CategoryIcon slug={category.slug} className="h-6 w-6" />
                </span>
                <span>
                  <span className="block font-extrabold">{t(categoryLabelKey(category.slug))}</span>
                  {bySlug.get(category.slug)?.product_count ? (
                    <span className="text-xs font-semibold text-[var(--site-muted)]">
                      {t('store.cats.items', { count: bySlug.get(category.slug)?.product_count || 0 })}
                    </span>
                  ) : null}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Community + Wholesale / STEM Partnerships */}
      <section className="border-t border-[#ebe1d1] bg-white py-14 sm:py-16">
        <div className="kv-container grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border-2 border-[var(--site-ink)] bg-[#fffaf2] p-6 shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-8">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                <CubeIcon className="h-4 w-4" />
                Global Builders Community
              </span>
              <h2 className="kv-display mt-2 text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl">
                Join the Model Engine Forum
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Share cold-start videos, compare break-in fuel mixes, browse dedicated single-model discussion boards, and learn directly from experienced makers around the world.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/forum" className="kv-btn kv-btn-red kv-btn-sm">
                Visit Forum →
              </Link>
              <Link href="/forum/products" className="site-secondary-action px-4 py-2 text-xs font-bold">
                Product Discussion Boards
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border-2 border-[var(--site-ink)] bg-white p-6 shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-8">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                <AcademicCapIcon className="h-4 w-4" />
                STEM Education, Wholesale &amp; Distributors
              </span>
              <h2 className="kv-display mt-2 text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl">
                Schools, Hobby Shops &amp; Bulk Orders
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Equipping a mechanical engineering classroom, museum gift shop, or hobby store? Reach out for bulk pricing, spare-part bundles, and wholesale cooperation.
              </p>
              <div className="mt-4 flex flex-wrap gap-4 text-xs font-bold text-[var(--site-ink)] sm:text-sm">
                <a href="mailto:service@kavten.com" className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]">
                  <EnvelopeIcon className="h-4 w-4 text-blue-700" />
                  Support: service@kavten.com
                </a>
                <a href="mailto:sales@kavten.com" className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]">
                  <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  Sales: sales@kavten.com
                </a>
                <a
                  href="https://wa.me/8619306210855"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]"
                >
                  <PhoneIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  +86 193 0621 0855
                </a>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={href('/contact?inquiry_type=wholesale')} className="kv-btn kv-btn-red kv-btn-sm">
                Send Partnership Inquiry
              </Link>
              <Link href={href('/shipping-policy')} className="site-secondary-action px-4 py-2 text-xs font-bold">
                Shipping &amp; Policies
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
