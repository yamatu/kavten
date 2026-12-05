'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  InformationCircleIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  SparklesIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';
import {
  DEFAULT_SITE_NAV_CONFIG,
  SiteNavService,
  type SiteNavConfig,
  type SiteNavItem,
} from '@/services/site-nav.service';
import { SocialMediaService } from '@/services/social-media.service';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

interface CommunityHelpHubViewProps {
  initialNav?: SiteNavConfig;
  initialWhatsAppUrl?: string;
}

interface CardPresentation {
  accent: string;
  tint: string;
  cta: string;
  kicker: string;
  highlights: string[];
}

const PRESENTATION_BY_ICON: Record<string, CardPresentation> = {
  community: {
    accent: '#d11b2b',
    tint: 'linear-gradient(135deg, #fff5f5 0%, #ffffff 72%)',
    cta: 'Enter Community Forum',
    kicker: 'Builders Forum',
    highlights: ['Share cold-start runs & videos', 'Carb, nitro & fuel tuning Q&A', 'Connect with collectors worldwide'],
  },
  guides: {
    accent: '#d97706',
    tint: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 72%)',
    cta: 'Explore Build Guides',
    kicker: 'Workshop Knowledge',
    highlights: ['Step-by-step assembly tutorials', 'First-run break-in & fuel checklists', 'Carburetor & troubleshooting guides'],
  },
  manuals: {
    accent: '#1d4ed8',
    tint: 'linear-gradient(135deg, #eff6ff 0%, #ffffff 72%)',
    cta: 'Search PDF Manuals',
    kicker: 'Official PDF Library',
    highlights: ['Search by engine model code', 'Operating manuals & wiring diagrams', 'Exploded views & parts lists'],
  },
  track: {
    accent: '#0f766e',
    tint: 'linear-gradient(135deg, #f0fdfa 0%, #ffffff 72%)',
    cta: 'Track Your Parcel',
    kicker: 'Worldwide Logistics',
    highlights: ['Real-time international parcel lookup', 'Carrier & dispatch status updates'],
  },
  contact: {
    accent: '#15803d',
    tint: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 72%)',
    cta: 'Contact Our Team',
    kicker: 'Direct Workshop Support',
    highlights: ['Spare-part matching & quotes', 'Order & technical assistance'],
  },
  about: {
    accent: '#1f1b18',
    tint: 'linear-gradient(135deg, #fbf7f0 0%, #ffffff 72%)',
    cta: 'Read Our Story',
    kicker: 'Inside Kavten',
    highlights: ['Quality-tested working model engines', 'Careful packaging & global shipping'],
  },
  link: {
    accent: '#d11b2b',
    tint: 'linear-gradient(135deg, #fbf7f0 0%, #ffffff 72%)',
    cta: 'Open Page',
    kicker: 'Kavten Resource',
    highlights: ['Quick workshop destination'],
  },
};

function HubIcon({ icon, className = 'h-6 w-6' }: { icon?: string; className?: string }) {
  switch (icon) {
    case 'community':
      return <ChatBubbleLeftRightIcon className={className} aria-hidden="true" />;
    case 'guides':
      return <BookOpenIcon className={className} aria-hidden="true" />;
    case 'manuals':
      return <DocumentTextIcon className={className} aria-hidden="true" />;
    case 'track':
      return <TruckIcon className={className} aria-hidden="true" />;
    case 'contact':
      return <EnvelopeIcon className={className} aria-hidden="true" />;
    case 'about':
      return <InformationCircleIcon className={className} aria-hidden="true" />;
    default:
      return <LinkIcon className={className} aria-hidden="true" />;
  }
}

function isExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function getPresentation(item: SiteNavItem): CardPresentation {
  return PRESENTATION_BY_ICON[item.icon] || PRESENTATION_BY_ICON.link;
}

export default function CommunityHelpHubView({
  initialNav,
  initialWhatsAppUrl,
}: CommunityHelpHubViewProps) {
  const { href } = usePublicI18n();
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState('');

  const { data: navData = initialNav ?? DEFAULT_SITE_NAV_CONFIG } = useQuery({
    queryKey: ['public', 'site-nav'] as const,
    queryFn: () => SiteNavService.getPublic(),
    initialData: initialNav ?? DEFAULT_SITE_NAV_CONFIG,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const { data: socialMedia } = useQuery({
    queryKey: ['public', 'social-media'] as const,
    queryFn: () => SocialMediaService.getPublic(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const items = useMemo(() => {
    const list = Array.isArray(navData?.items) ? navData.items : DEFAULT_SITE_NAV_CONFIG.items;
    return list
      .filter((item) => item && item.enabled !== false && item.placement !== 'hidden' && item.label && item.href)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [navData]);

  const featuredItems = items.slice(0, items.length >= 6 ? 3 : 2);
  const secondaryItems = items.slice(items.length >= 6 ? 3 : 2);
  const whatsAppLink = String(socialMedia?.whatsapp_url || initialWhatsAppUrl || 'https://wa.me/8619306210855').trim();

  const handleQuickTrack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = orderNumber.trim();
    router.push(href(cleaned ? `/track-order?order=${encodeURIComponent(cleaned)}` : '/track-order'));
  };

  return (
    <div className="kv-auth-shell">
      {/* Hero Banner */}
      <section className="border-b-2 border-[var(--site-ink)]/12 px-4 pb-10 pt-12 sm:px-6 sm:pb-12 sm:pt-16 lg:px-8">
        <div className="kv-container">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)]">
              <SparklesIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
              Kavten Workshop Hub
            </span>

            <h1 className="kv-display mt-5 text-3xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-5xl">
              {navData?.hub_label || 'Community & Help'}
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
              {navData?.hub_subtitle ||
                'Connect with fellow model engine builders, dive into hands-on assembly guides, track worldwide parcels, or reach our workshop team directly.'}
            </p>

            {/* Interactive Quick Jump Pills */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              {items.map((item) => {
                const external = isExternalUrl(item.href);
                const targetHref = external ? item.href : href(item.href);
                return (
                  <Link
                    key={item.key}
                    href={targetHref}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noopener noreferrer' : undefined}
                    className="kv-hub-pill inline-flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)]"
                  >
                    <HubIcon icon={item.icon} className="h-4 w-4 text-[var(--site-primary)]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main 5-Card Interactive Showcase */}
      <section className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="kv-container space-y-6">
          {/* Top Row: 2 Prominent Featured Cards (Community + Guides) */}
          {featuredItems.length > 0 ? (
            <div className={`grid grid-cols-1 gap-6 ${featuredItems.length >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
              {featuredItems.map((item) => {
                const style = getPresentation(item);
                const external = isExternalUrl(item.href);
                const targetHref = external ? item.href : href(item.href);
                return (
                  <Link
                    key={item.key}
                    href={targetHref}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noopener noreferrer' : undefined}
                    className="kv-hub-card group flex flex-col justify-between p-6 sm:p-8"
                    style={{
                      background: style.tint,
                      ['--hub-accent' as string]: style.accent,
                    }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <span className="kv-hub-card-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--site-ink)] bg-white text-[var(--site-ink)] shadow-[3px_3px_0_var(--site-ink)]">
                          <HubIcon icon={item.icon} className="h-7 w-7" />
                        </span>
                        <span className="rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
                          {item.badge || style.kicker}
                        </span>
                      </div>

                      <h2 className="kv-display mt-5 text-2xl font-extrabold text-[var(--site-ink)] sm:text-[1.65rem]">
                        {item.label}
                      </h2>

                      {item.description ? (
                        <p className="mt-2 text-sm leading-relaxed text-[var(--site-muted)]">
                          {item.description}
                        </p>
                      ) : null}

                      <ul className="mt-5 space-y-2">
                        {style.highlights.map((point) => (
                          <li key={point} className="flex items-center gap-2.5 text-xs font-semibold text-[var(--site-ink)]/85">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: style.accent }}
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-7 flex items-center justify-between border-t border-dashed border-[#dfd3c0] pt-4">
                      <span
                        className="inline-flex items-center gap-2 text-sm font-extrabold"
                        style={{ color: style.accent }}
                      >
                        <span>{style.cta}</span>
                        <ArrowRightIcon className="kv-hub-card-arrow h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="rounded-lg border border-[#e3d7c6] bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--site-muted)]">
                        {item.href}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : null}

          {/* Second Row: 3 Essential Service & Story Cards (Track Order + Contact + About) */}
          {secondaryItems.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {secondaryItems.map((item) => {
                const style = getPresentation(item);
                const external = isExternalUrl(item.href);
                const targetHref = external ? item.href : href(item.href);
                return (
                  <Link
                    key={item.key}
                    href={targetHref}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noopener noreferrer' : undefined}
                    className="kv-hub-card group flex flex-col justify-between p-6"
                    style={{
                      background: style.tint,
                      ['--hub-accent' as string]: style.accent,
                    }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="kv-hub-card-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--site-ink)] bg-white text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)]">
                          <HubIcon icon={item.icon} className="h-6 w-6" />
                        </span>
                        <span className="rounded-full border border-[#dfd2be] bg-white px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                          {item.badge || style.kicker}
                        </span>
                      </div>

                      <h2 className="kv-display mt-4 text-xl font-extrabold text-[var(--site-ink)]">
                        {item.label}
                      </h2>

                      {item.description ? (
                        <p className="mt-2 text-xs leading-relaxed text-[var(--site-muted)] sm:text-sm">
                          {item.description}
                        </p>
                      ) : null}

                      <ul className="mt-4 space-y-1.5">
                        {style.highlights.map((point) => (
                          <li key={point} className="flex items-center gap-2 text-xs font-semibold text-[var(--site-ink)]/80">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: style.accent }}
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-dashed border-[#dfd3c0] pt-3.5">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold sm:text-sm"
                        style={{ color: style.accent }}
                      >
                        <span>{style.cta}</span>
                        <ArrowRightIcon className="kv-hub-card-arrow h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : null}

          {/* Interactive Fast-Lane Action Panel (Quick Track + WhatsApp + Join Community) */}
          <div className="kv-hub-fastlane mt-4 rounded-2xl bg-white p-6 sm:p-7">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.09em] text-[var(--site-primary)]">
                  Fast Lane
                </p>
                <h2 className="kv-display mt-1 text-xl font-extrabold text-[var(--site-ink)]">
                  Checking an order or need quick workshop advice?
                </h2>
                <form onSubmit={handleQuickTrack} className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:max-w-lg">
                  <div className="relative flex-1">
                    <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-muted)]" />
                    <input
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="Enter order number (optional)..."
                      className="kv-auth-input pl-10"
                    />
                  </div>
                  <button type="submit" className="pdp-action-btn pdp-action-btn--cart shrink-0">
                    <TruckIcon className="h-4.5 w-4.5" aria-hidden="true" />
                    <span>Track Order</span>
                  </button>
                </form>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={whatsAppLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pdp-action-btn pdp-action-btn--whatsapp"
                >
                  <ChatBubbleLeftRightIcon className="h-4.5 w-4.5 text-[#16a34a]" aria-hidden="true" />
                  <span>WhatsApp Support</span>
                </a>
                <Link href={href('/register?returnUrl=/forum')} className="pdp-action-btn pdp-action-btn--neutral">
                  <span>Join Builders Club</span>
                  <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
