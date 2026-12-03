import Link from 'next/link';
import { CogIcon, WrenchScrewdriverIcon, CubeTransparentIcon, LockClosedIcon, PlusIcon, GiftIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { STORE_BRANDS } from '@/lib/store-catalog';

type T = (key: string, vars?: Record<string, string | number>) => string;

export function BrandMarquee({ t, href }: { t: T; href: (p: string) => string }) {
  const brands = [...STORE_BRANDS, ...STORE_BRANDS];
  return (
    <section className="overflow-hidden border-y border-[var(--site-line)] bg-[var(--site-accent-soft)] py-5" aria-label={t('store.brands.title')}>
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

const WHY = [
  { icon: CogIcon, key: '1', tone: '#FDEBE8' },
  { icon: WrenchScrewdriverIcon, key: '2', tone: '#FDF3D7' },
  { icon: CubeTransparentIcon, key: '3', tone: '#EBF5F0' },
  { icon: LockClosedIcon, key: '4', tone: '#ECF3F9' },
];

export function WhyKavten({ t }: { t: T }) {
  return (
    <section className="bg-[var(--site-cream)] py-16 lg:py-20">
      <div className="kv-container">
        <h2 className="kv-display max-w-2xl text-4xl font-extrabold text-[var(--site-ink)] sm:text-5xl">{t('store.why.title')}</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map(({ icon: Icon, key, tone }) => (
            <div key={key} className="kv-card p-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[var(--site-ink)]/80" style={{ background: tone }}>
                <Icon className="h-6 w-6 text-[var(--site-ink)]" />
              </span>
              <h3 className="kv-display mt-5 text-xl font-extrabold text-[var(--site-ink)]">{t(`store.why.${key}.title`)}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--site-muted)]">{t(`store.why.${key}.text`)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function GiftBanner({ t, href }: { t: T; href: (p: string) => string }) {
  return (
    <section className="bg-white py-16">
      <div className="kv-container">
        <div className="relative overflow-hidden rounded-[2rem] border-2 border-[var(--site-ink)]/85 bg-[linear-gradient(135deg,#fff9f0_0%,#fdebe7_58%,#fff4dc_100%)] px-6 py-12 text-[var(--site-ink)] shadow-[6px_6px_0_rgba(31,27,24,0.12)] sm:px-12">
          <div className="kv-dots absolute inset-0 opacity-60" aria-hidden />
          <GiftIcon className="pointer-events-none absolute -right-8 -top-8 h-44 w-44 text-[var(--site-primary)] opacity-10 sm:h-56 sm:w-56" aria-hidden />
          <div className="relative max-w-2xl">
            <h2 className="kv-display text-4xl font-extrabold text-[var(--site-ink)] sm:text-5xl">{t('store.gift.title')}</h2>
            <p className="mt-4 text-lg leading-8 text-[var(--site-muted)]">{t('store.gift.text')}</p>
            <Link href={href('/contact')} className="kv-btn kv-btn-red mt-8">{t('store.gift.cta')} <ArrowRightIcon className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StoreFaq({ t }: { t: T }) {
  const items = [1, 2, 3, 4];
  return (
    <section id="kavten-faq" className="bg-[var(--site-cream)] py-16 lg:py-20">
      <div className="kv-container grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <h2 className="kv-display text-4xl font-extrabold text-[var(--site-ink)] sm:text-5xl">{t('store.faq.title')}</h2>
        <div className="space-y-3">
          {items.map((n) => (
            <details key={n} className="group kv-card overflow-hidden" open={n === 1}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-bold">
                {t(`store.faq.q${n}`)}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/80 bg-[var(--site-yellow)] transition-transform group-open:rotate-45">
                  <PlusIcon className="h-4 w-4" />
                </span>
              </summary>
              <p className="faq-answer border-t-2 border-dashed border-[var(--site-line)] px-5 py-4 text-sm leading-7 text-[var(--site-muted)]">{t(`store.faq.a${n}`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
