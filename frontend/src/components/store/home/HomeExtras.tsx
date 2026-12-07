import Link from 'next/link';
import {
  ArrowRightIcon,
  BoltIcon,
  ChatBubbleLeftRightIcon,
  CogIcon,
  EnvelopeIcon,
  FireIcon,
  PhoneIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TruckIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import { STORE_BRANDS } from '@/lib/store-catalog';
import HomeFaqAccordion, { type HomeFaqItem } from '@/components/store/home/HomeFaqAccordion';

type T = (key: string, vars?: Record<string, string | number>) => string;
type HrefFn = (p: string) => string;

const identityHref: HrefFn = (p) => p;

export function BrandMarquee({ t, href }: { t: T; href: HrefFn }) {
  const brands = [...STORE_BRANDS, ...STORE_BRANDS];
  return (
    <section
      className="overflow-hidden border-y border-[var(--site-line)] bg-[var(--site-accent-soft)] py-5"
      aria-label={t('store.brands.title')}
    >
      <div className="kv-marquee gap-4">
        {brands.map((brand, index) => (
          <Link
            key={`${brand}-${index}`}
            href={href(`/products?search=${encodeURIComponent(brand)}`)}
            className="kv-display flex items-center gap-4 whitespace-nowrap px-2 text-2xl font-extrabold text-[var(--site-ink)] hover:text-[var(--site-primary)] sm:text-3xl"
            tabIndex={index >= STORE_BRANDS.length ? -1 : undefined}
          >
            {brand}
            <span className="h-2 w-2 rotate-45 bg-[var(--site-primary)]" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}

const WHY_PILLARS = [
  {
    num: '01',
    icon: CogIcon,
    badge: '15+ Genuine Brands',
    tone: '#FDEBE8',
    title: 'Real Working Mechanics',
    text: 'Pistons compress, flywheels spin, and live steam hisses. Every engine from TOYAN, TECHING, CISON, and RETROL is a genuine functioning machine—never a hollow ornament.',
    linkHref: '/categories/model-engines',
    linkLabel: 'Browse Model Engines',
  },
  {
    num: '02',
    icon: TruckIcon,
    badge: '1–3 Day Dispatch',
    tone: '#EBF5F0',
    title: 'QC Checked & Foam-Packed',
    text: 'Orders are inspected for version accuracy and packed in export-grade foam before dispatch, with tracked international delivery in 3–14 business days to major routes.',
    linkHref: '/shipping-policy',
    linkLabel: 'Shipping & Delivery',
  },
  {
    num: '03',
    icon: WrenchScrewdriverIcon,
    badge: '24h Support & RMA',
    tone: '#FDF3D7',
    title: 'Spare Parts & Warranty Help',
    text: 'Starters, glow plugs, gaskets, and replacement parts matched to the engines we carry—backed by 7-day arrival inspection, 30-day RMA returns, and 24h weekday support.',
    linkHref: '/warranty-policy',
    linkLabel: 'Warranty & Parts',
  },
  {
    num: '04',
    icon: ChatBubbleLeftRightIcon,
    badge: 'Verified Buyers',
    tone: '#ECF3F9',
    title: 'Active Builder Community',
    text: 'Read 100% order-verified buyer reviews with bench photos, and join our Model Engine Forum for carb tuning, break-in checklists, and cold-start videos.',
    linkHref: '/forum',
    linkLabel: 'Visit Engine Forum',
  },
] as const;

export function WhyKavten({ t, href = identityHref }: { t: T; href?: HrefFn }) {
  return (
    <section className="bg-transparent py-14 lg:py-20">
      <div className="kv-container">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
              The Kavten Standard
            </span>
            <h2 className="kv-display mt-2.5 text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl lg:text-5xl">
              {t('store.why.title') || 'Why builders choose Kavten'}
            </h2>
          </div>
          <Link
            href={href('/about')}
            className="inline-flex items-center gap-1 text-sm font-extrabold text-[var(--site-primary)] hover:underline"
          >
            Our story &amp; QC process
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:mt-10 lg:grid-cols-4 lg:gap-5">
          {WHY_PILLARS.map(({ num, icon: Icon, badge, tone, title, text, linkHref, linkLabel }) => (
            <div
              key={num}
              className="group flex flex-col justify-between rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[4px_4px_0_rgba(31,27,24,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_rgba(200,32,32,0.16)] sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[var(--site-ink)]/80"
                    style={{ background: tone }}
                  >
                    <Icon className="h-5 w-5 text-[var(--site-ink)]" />
                  </span>
                  <span className="rounded-full border border-[#e5d9c5] bg-[var(--site-cream)] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5c4b3b]">
                    {badge}
                  </span>
                </div>
                <h3 className="kv-display mt-4 text-lg font-extrabold leading-snug text-[var(--site-ink)] sm:text-xl">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--site-muted)]">{text}</p>
              </div>

              <div className="mt-4 border-t border-[#f0e6d6] pt-3">
                <Link
                  href={href(linkHref)}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-ink)] transition group-hover:text-[var(--site-primary)]"
                >
                  {linkLabel}
                  <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const BUILD_TRACKS = [
  {
    Icon: BoltIcon,
    tag: 'Indoor & Beginner Friendly',
    title: 'Full-Metal Electric & Stirling Kits',
    desc: 'Zero fuel or fumes—ideal desktop V8/L4 builds and unforgettable engineering gifts.',
    href: '/categories/3d-metal-model-kits',
    tone: '#FEF3C7',
  },
  {
    Icon: FireIcon,
    tag: 'Ages 16+ · Real Combustion',
    title: 'Nitro & Gasoline Model Engines',
    desc: 'Multi-cylinder TOYAN & CISON powerplants built for bench stands and scale RC.',
    href: '/categories/model-engines',
    tone: '#FDEBE8',
  },
  {
    Icon: SparklesIcon,
    tag: 'Classic Mechanics & STEM',
    title: 'Live Steam & Stirling Models',
    desc: 'Heat-driven flywheels, brass boilers, and kinetic models ready out of the box.',
    href: '/categories/steam-engines',
    tone: '#EBF5F0',
  },
] as const;

export function GiftBanner({ t, href }: { t: T; href: HrefFn }) {
  return (
    <section className="bg-white/60 py-14 lg:py-16">
      <div className="kv-container">
        <div className="relative overflow-hidden rounded-3xl border-2 border-[var(--site-ink)] bg-[linear-gradient(135deg,#fffaf2_0%,#fef0e6_52%,#fff6e3_100%)] p-6 shadow-[6px_6px_0_rgba(31,27,24,0.1)] sm:p-10 lg:p-12">
          <div className="kv-dots absolute inset-0 opacity-50" aria-hidden />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
            {/* Left: Editorial Copy & Dual CTAs */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3d2bc] bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                <ShieldCheckIcon className="h-4 w-4" />
                Gift &amp; First-Build Guide
              </span>
              <h2 className="kv-display mt-3.5 text-3xl font-extrabold leading-tight text-[var(--site-ink)] sm:text-4xl lg:text-[42px]">
                Not sure which engine fits your bench — or gift budget?
              </h2>
              <p className="mt-3.5 max-w-xl text-sm leading-7 text-slate-700 sm:text-base sm:leading-7">
                Whether you&apos;re picking a clean desk-friendly metal V8 kit for a weekend builder or a roaring 28cc nitro engine for a seasoned gearhead, tell us who it&apos;s for and we&apos;ll suggest the right match.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href={href('/contact?inquiry_type=general')}
                  className="kv-btn kv-btn-red inline-flex items-center justify-center gap-2"
                >
                  {t('store.gift.cta') || 'Ask for a Recommendation'}
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <Link
                  href="/forum"
                  className="kv-btn kv-btn-white inline-flex items-center justify-center gap-2"
                >
                  <ChatBubbleLeftRightIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  Explore Builder Forum
                </Link>
              </div>
            </div>

            {/* Right: 3 Concrete Quick-Pick Build Tracks */}
            <div className="space-y-3">
              {BUILD_TRACKS.map(({ Icon, tag, title, desc, href: target, tone }) => (
                <Link
                  key={title}
                  href={href(target)}
                  className="group flex items-center gap-3.5 rounded-2xl border-2 border-[var(--site-ink)]/85 bg-white/95 p-3.5 shadow-[3px_3px_0_rgba(31,27,24,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--site-primary)] sm:p-4"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--site-ink)]/20"
                    style={{ background: tone }}
                  >
                    <Icon className="h-5 w-5 text-[var(--site-ink)]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                      {tag}
                    </span>
                    <p className="truncate text-sm font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary)] sm:text-[15px]">
                      {title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {desc}
                    </p>
                  </div>
                  <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-[var(--site-primary)]" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StoreFaq({ t, href = identityHref }: { t: T; href?: HrefFn }) {
  const items: HomeFaqItem[] = [
    {
      id: 'home-faq-1',
      question: 'Do these model engines really run, and is fuel included?',
      answer:
        'Yes! Gas and nitro engines run on real hobby fuel, Stirling engines run on burner heat or warm water, steam engines run on live steam, and full-metal electric kits run via built-in motors. Because of international air-transport regulations, flammable fuel is never shipped—please source fuel locally.',
      linkHref: href('/categories/model-engines'),
      linkLabel: 'Explore working engines →',
    },
    {
      id: 'home-faq-2',
      question: 'Which kit is best for a beginner vs. an experienced builder?',
      answer:
        'For a first-time build or indoor desk gift, full-metal electric V8/L4 assembly kits (like TECHING) and ready-to-run Stirling models are clean and rewarding. Working nitro and gasoline engines (like TOYAN or CISON) are best for builders aged 16+ who enjoy mechanical tuning and outdoor/bench running.',
      linkHref: '/forum',
      linkLabel: 'Ask fellow builders in our Forum →',
    },
    {
      id: 'home-faq-3',
      question: 'How long does worldwide shipping take, and can I track my order?',
      answer:
        'Orders are inspected and packed within 1–3 business days at our China warehouse, with tracked international delivery typically taking 3–14 business days to the US, UK, Canada, EU, Australia, and Japan. You receive a tracking number by email and can check status anytime on our Track Order page.',
      linkHref: href('/shipping-policy'),
      linkLabel: 'See regional delivery time table →',
    },
    {
      id: 'home-faq-4',
      question: 'What is your return & warranty policy if a part is missing or faulty?',
      answer:
        'Please inspect your parcel within 7 days of delivery. Unused items in original packaging are eligible for 30-day RMA returns, and if a kit arrives with a defective or missing component, our team responds within 24 hours and prioritizes shipping the exact replacement part.',
      linkHref: href('/returns'),
      linkLabel: 'Read Returns & Warranty Policies →',
    },
    {
      id: 'home-faq-5',
      question: 'Can I buy replacement parts or get tuning help after unboxing?',
      answer:
        'Absolutely. We stock genuine spare parts, starters, glow plugs, and accessories in our Parts & Accessories section, and you can always reach our support team at service@kavten.com (or service@kavten.com for bulk quotes) or post build questions in each model’s dedicated Forum discussion board.',
      linkHref: href('/categories/parts-accessories'),
      linkLabel: 'Browse Parts & Accessories →',
    },
  ];

  return (
    <section id="kavten-faq" className="bg-transparent py-14 lg:py-20">
      <div className="kv-container grid gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-12">
        {/* Left Sticky Summary & Support Card */}
        <div className="lg:sticky lg:top-24">
          <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
            Quick Answers
          </span>
          <h2 className="kv-display mt-2.5 text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl lg:text-5xl">
            {t('store.faq.title') || 'Questions, answered'}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
            Honest answers on how our engines run, worldwide tracked shipping, 30-day RMA returns, and spare parts support.
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href={href('/faq')} className="kv-btn kv-btn-red kv-btn-sm">
              Full FAQ Help Center →
            </Link>
            <Link href={href('/track-order')} className="site-secondary-action px-4 py-2 text-xs font-bold">
              Track Order
            </Link>
          </div>

          <div className="mt-6 rounded-2xl border border-[#e3d7c3] bg-white/90 p-4 text-xs">
            <p className="font-extrabold text-[var(--site-ink)]">Need a human answer?</p>
            <div className="mt-2.5 flex flex-col gap-2 font-semibold text-slate-700 sm:flex-row sm:flex-wrap sm:gap-x-5">
              <a
                href="mailto:service@kavten.com"
                className="inline-flex items-center gap-1.5 hover:text-[var(--site-primary)]"
              >
                <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                sales@kavten.com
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
        </div>

        {/* Right Smooth CSS-Grid Accordion */}
        <HomeFaqAccordion items={items} />
      </div>
    </section>
  );
}
