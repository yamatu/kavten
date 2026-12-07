'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  ArrowRightOnRectangleIcon,
  CheckBadgeIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  LifebuoyIcon,
  ShoppingBagIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { useCustomer } from '@/store/customer.store';
import { CustomerService, DEFAULT_AVATARS } from '@/services/customer.service';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { cn } from '@/lib/utils';

export type AccountNavKey = 'overview' | 'orders' | 'manuals' | 'tickets' | 'community' | 'profile';

interface AccountShellProps {
  active: AccountNavKey;
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  badges?: Partial<Record<AccountNavKey, number>>;
  children: ReactNode;
}

type TrackedBadgeKey = 'orders' | 'manuals' | 'tickets';
type BadgeCounts = Record<TrackedBadgeKey, number>;

const EMPTY_COUNTS: BadgeCounts = { orders: 0, manuals: 0, tickets: 0 };

// Lightweight module cache so switching tabs inside /account is instant with zero flicker.
let cachedCounts: { customerId: number; counts: BadgeCounts; fetchedAt: number } | null = null;

function seenStorageKey(customerId: number): string {
  return `kavten_account_seen_badges_v1:${customerId}`;
}

function readSeenCounts(customerId: number): BadgeCounts {
  if (typeof window === 'undefined') return { ...EMPTY_COUNTS };
  try {
    const raw = window.localStorage.getItem(seenStorageKey(customerId));
    if (!raw) return { ...EMPTY_COUNTS };
    const parsed = JSON.parse(raw) as Partial<BadgeCounts>;
    return {
      orders: Math.max(0, Number(parsed.orders) || 0),
      manuals: Math.max(0, Number(parsed.manuals) || 0),
      tickets: Math.max(0, Number(parsed.tickets) || 0),
    };
  } catch {
    return { ...EMPTY_COUNTS };
  }
}

function writeSeenCounts(customerId: number, counts: BadgeCounts): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(seenStorageKey(customerId), JSON.stringify(counts));
  } catch {
    // ignore storage errors in private mode
  }
}

const NAV_ITEMS: Array<{
  key: AccountNavKey;
  label: string;
  shortLabel: string;
  path: string;
  Icon: typeof Squares2X2Icon;
}> = [
  { key: 'overview', label: 'Overview', shortLabel: 'Overview', path: '/account', Icon: Squares2X2Icon },
  { key: 'orders', label: 'My Orders', shortLabel: 'Orders', path: '/account/orders', Icon: ShoppingBagIcon },
  { key: 'manuals', label: 'PDF Manuals', shortLabel: 'Manuals', path: '/account/manuals', Icon: DocumentTextIcon },
  { key: 'tickets', label: 'Support', shortLabel: 'Support', path: '/account/tickets', Icon: LifebuoyIcon },
  { key: 'community', label: 'Community', shortLabel: 'Community', path: '/account/community', Icon: ChatBubbleLeftRightIcon },
  { key: 'profile', label: 'Settings', shortLabel: 'Settings', path: '/account/profile', Icon: Cog6ToothIcon },
];

export function formatOrderStatusBadge(status: string): { label: string; cls: string } {
  switch (String(status || '').toLowerCase()) {
    case 'delivered':
      return { label: 'Delivered', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
    case 'shipped':
      return { label: 'Shipped', cls: 'border-sky-200 bg-sky-50 text-sky-800' };
    case 'processing':
      return { label: 'Processing', cls: 'border-violet-200 bg-violet-50 text-violet-800' };
    case 'confirmed':
      return { label: 'Confirmed', cls: 'border-blue-200 bg-blue-50 text-blue-800' };
    case 'cancelled':
      return { label: 'Cancelled', cls: 'border-rose-200 bg-rose-50 text-rose-700' };
    default:
      return { label: 'Pending', cls: 'border-amber-200 bg-amber-50 text-amber-800' };
  }
}

export function formatPaymentStatusBadge(status: string): { label: string; cls: string } {
  switch (String(status || '').toLowerCase()) {
    case 'paid':
      return { label: 'Paid', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
    case 'partially_refunded':
      return { label: 'Partial Refund', cls: 'border-orange-200 bg-orange-50 text-orange-800' };
    case 'refunded':
      return { label: 'Refunded', cls: 'border-stone-200 bg-stone-100 text-stone-700' };
    case 'refund_pending':
      return { label: 'Refund Pending', cls: 'border-amber-200 bg-amber-50 text-amber-800' };
    case 'failed':
      return { label: 'Payment Failed', cls: 'border-rose-200 bg-rose-50 text-rose-700' };
    default:
      return { label: 'Unpaid', cls: 'border-amber-200 bg-amber-50 text-amber-800' };
  }
}

export default function AccountShell({
  active,
  title,
  subtitle,
  headerAction,
  badges,
  children,
}: AccountShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { href } = usePublicI18n();
  const { customer, isAuthenticated, hasHydrated, logout, checkAuth } = useCustomer();
  const [authReady, setAuthReady] = useState(false);

  const customerId = customer?.id || 0;
  const [liveCounts, setLiveCounts] = useState<BadgeCounts>(() => {
    if (customerId && cachedCounts && cachedCounts.customerId === customerId) {
      return cachedCounts.counts;
    }
    return { ...EMPTY_COUNTS };
  });
  const [countsLoaded, setCountsLoaded] = useState<boolean>(
    Boolean(customerId && cachedCounts && cachedCounts.customerId === customerId),
  );
  const [seenCounts, setSeenCounts] = useState<BadgeCounts>(() =>
    customerId ? readSeenCounts(customerId) : { ...EMPTY_COUNTS },
  );

  useEffect(() => {
    if (!hasHydrated) return;
    let alive = true;
    const verify = async () => {
      if (!isAuthenticated) {
        const returnPath = pathname || '/account';
        router.replace(href(`/login?returnUrl=${encodeURIComponent(returnPath)}`));
        return;
      }
      await checkAuth();
      if (alive) setAuthReady(true);
    };
    void verify();
    return () => {
      alive = false;
    };
  }, [checkAuth, hasHydrated, href, isAuthenticated, pathname, router]);

  // Fetch consistent account counts once per customer (cached across tabs) so every
  // subpage shows identical unread badges instead of disappearing on tab switch.
  useEffect(() => {
    if (!authReady || !customerId) return;
    setSeenCounts(readSeenCounts(customerId));

    const now = Date.now();
    if (cachedCounts && cachedCounts.customerId === customerId && now - cachedCounts.fetchedAt < 30_000) {
      setLiveCounts(cachedCounts.counts);
      setCountsLoaded(true);
      return;
    }

    let alive = true;
    void CustomerService.getOverview()
      .then((data) => {
        if (!alive) return;
        const next: BadgeCounts = {
          orders: Number(data?.stats?.total_orders) || 0,
          manuals: Number(data?.stats?.purchased_manuals_count) || 0,
          tickets: Number(data?.stats?.open_tickets) || 0,
        };
        cachedCounts = { customerId, counts: next, fetchedAt: Date.now() };
        setLiveCounts(next);
        setCountsLoaded(true);
      })
      .catch(() => {
        // Fallback to any page-provided counts if overview call fails
        if (alive) setCountsLoaded(true);
      });

    return () => {
      alive = false;
    };
  }, [authReady, customerId]);

  // Combine overview counts with fresher page-level counts (e.g. if a page just loaded)
  const effectiveCounts = useMemo<BadgeCounts>(() => {
    return {
      orders: countsLoaded ? liveCounts.orders : (badges?.orders ?? liveCounts.orders),
      manuals: countsLoaded ? liveCounts.manuals : (badges?.manuals ?? liveCounts.manuals),
      tickets:
        typeof badges?.tickets === 'number' && active === 'tickets'
          ? badges.tickets
          : liveCounts.tickets,
    };
  }, [active, badges?.manuals, badges?.orders, badges?.tickets, countsLoaded, liveCounts]);

  // Dismiss the active section's badge permanently once viewed (until a new item arrives),
  // and clamp seen counts downwards if an order/ticket was deleted so future items still alert.
  useEffect(() => {
    if (!customerId || !countsLoaded) return;
    const currentSeen = readSeenCounts(customerId);
    const nextSeen: BadgeCounts = { ...currentSeen };
    let changed = false;

    (['orders', 'manuals', 'tickets'] as TrackedBadgeKey[]).forEach((k) => {
      if (effectiveCounts[k] < nextSeen[k]) {
        nextSeen[k] = effectiveCounts[k];
        changed = true;
      }
    });

    if (active === 'orders' || active === 'manuals' || active === 'tickets') {
      if (effectiveCounts[active] > nextSeen[active]) {
        nextSeen[active] = effectiveCounts[active];
        changed = true;
      }
    }

    if (changed) {
      writeSeenCounts(customerId, nextSeen);
      setSeenCounts(nextSeen);
    }
  }, [active, countsLoaded, customerId, effectiveCounts]);

  const unreadBadges = useMemo<Partial<Record<AccountNavKey, number>>>(() => {
    if (!countsLoaded) return {};
    return {
      orders: active === 'orders' ? 0 : Math.max(0, effectiveCounts.orders - seenCounts.orders),
      manuals: active === 'manuals' ? 0 : Math.max(0, effectiveCounts.manuals - seenCounts.manuals),
      tickets: active === 'tickets' ? 0 : Math.max(0, effectiveCounts.tickets - seenCounts.tickets),
    };
  }, [active, countsLoaded, effectiveCounts, seenCounts]);

  const handleLogout = async () => {
    cachedCounts = null;
    await logout();
    toast.success('Signed out successfully');
    router.push(href('/'));
  };

  if (!hasHydrated || !isAuthenticated || !customer || !authReady) {
    return (
      <Layout>
        <div className="flex min-h-[65vh] items-center justify-center bg-[#faf5ec]">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#e5d9c6] border-t-[var(--site-primary)]" />
        </div>
      </Layout>
    );
  }

  const displayName = (customer.display_name || '').trim() || customer.full_name || 'Member';
  const avatarSrc = customer.avatar_url || DEFAULT_AVATARS[0];
  const memberSince = customer.created_at
    ? new Date(customer.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : '';

  return (
    <Layout>
      <div className="min-h-screen bg-[#faf5ec] pb-16 pt-5 sm:pt-8">
        <div className="kv-container space-y-5 sm:space-y-6">
          {/* Compact Editorial Account Header */}
          <div className="rounded-[16px] border border-[#e5d9c6] bg-white px-4 py-4 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.22)] sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-center justify-between gap-3.5">
              <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                <Link
                  href={href('/account/community')}
                  className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[#dfd2be] bg-[#faf5ec] sm:h-14 sm:w-14"
                  title="Edit community avatar"
                >
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                </Link>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="kv-display truncate text-lg font-extrabold text-[var(--site-ink)] sm:text-2xl">
                      {displayName}
                    </h1>
                    {customer.is_verified ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckBadgeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--site-muted)] sm:text-sm">
                    <span className="truncate">{customer.email}</span>
                    {memberSince ? (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline">Member since {memberSince}</span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#dfd2be] bg-[#faf5ec] px-3.5 py-2 text-xs font-bold text-[var(--site-ink)] transition-colors hover:border-[var(--site-ink)] hover:bg-white active:scale-[0.98] sm:text-sm"
              >
                <ArrowRightOnRectangleIcon className="h-4 w-4 text-[var(--site-muted)]" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Tab Bar — clean 1-tap switching without stacking */}
          <nav
            aria-label="Account sections"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:hidden"
          >
            {NAV_ITEMS.map(({ key, shortLabel, path, Icon }) => {
              const isActive = active === key;
              const badgeCount = unreadBadges[key];
              return (
                <Link
                  key={key}
                  href={href(path)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-all active:scale-[0.98]',
                    isActive
                      ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white shadow-sm'
                      : 'border-[#e4d7c3] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]/40',
                  )}
                >
                  <Icon className={cn('h-4 w-4', isActive ? 'text-white' : 'text-[var(--site-primary)]')} aria-hidden="true" />
                  <span>{shortLabel}</span>
                  {badgeCount && badgeCount > 0 ? (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none',
                        isActive ? 'bg-white/20 text-white' : 'bg-[#fdf1ee] text-[var(--site-primary)]',
                      )}
                    >
                      {badgeCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {/* Desktop 2-Column Workspace */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
            {/* Desktop Sticky Sidebar */}
            <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block">
              <nav
                aria-label="Account navigation"
                className="rounded-[16px] border border-[#e5d9c6] bg-white p-2 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]"
              >
                <ul className="space-y-1">
                  {NAV_ITEMS.map(({ key, label, path, Icon }) => {
                    const isActive = active === key;
                    const badgeCount = unreadBadges[key];
                    return (
                      <li key={key}>
                        <Link
                          href={href(path)}
                          aria-current={isActive ? 'page' : undefined}
                          className={cn(
                            'flex items-center justify-between gap-2.5 rounded-[11px] px-3.5 py-2.5 text-sm transition-colors',
                            isActive
                              ? 'bg-[#fdf1ee] font-extrabold text-[var(--site-primary)]'
                              : 'font-semibold text-[var(--site-ink)]/85 hover:bg-[#faf5ec] hover:text-[var(--site-ink)]',
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon
                              className={cn(
                                'h-[18px] w-[18px] shrink-0',
                                isActive ? 'text-[var(--site-primary)]' : 'text-[var(--site-muted)]',
                              )}
                              aria-hidden="true"
                            />
                            <span>{label}</span>
                          </span>
                          {badgeCount && badgeCount > 0 ? (
                            <span className="rounded-full bg-[var(--site-primary)] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                              {badgeCount}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              {/* Compact Minimalist Help Card */}
              <div className="rounded-[16px] border border-[#e5d9c6] bg-white p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                  Workshop Support
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--site-muted)]">
                  Questions on fitment, wiring, or an existing order? Our team replies within 1 business day.
                </p>
                <a
                  href="mailto:service@kavten.com"
                  className="mt-3 flex items-center gap-2 text-xs font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                >
                  <EnvelopeIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
                  <span>service@kavten.com</span>
                </a>
                <Link
                  href={href('/account/tickets')}
                  className="mt-3 inline-flex w-full items-center justify-center rounded-[10px] border border-[#dfd2be] bg-[#faf5ec] px-3 py-2 text-xs font-extrabold text-[var(--site-ink)] transition-colors hover:border-[var(--site-ink)] hover:bg-white"
                >
                  Open Support Desk
                </Link>
              </div>
            </aside>

            {/* Main Content Workspace */}
            <main className="min-w-0 space-y-5">
              {title || headerAction ? (
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    {title ? (
                      <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                        {title}
                      </h2>
                    ) : null}
                    {subtitle ? (
                      <p className="mt-1 text-xs text-[var(--site-muted)] sm:text-sm">{subtitle}</p>
                    ) : null}
                  </div>
                  {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
                </div>
              ) : null}

              {children}
            </main>
          </div>
        </div>
      </div>
    </Layout>
  );
}
