'use client';

import { useEffect, useState, type ReactNode } from 'react';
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
import { DEFAULT_AVATARS } from '@/services/customer.service';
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
  const { customer, isAuthenticated, logout, checkAuth } = useCustomer();
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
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
  }, [checkAuth, href, isAuthenticated, pathname, router]);

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out successfully');
    router.push(href('/'));
  };

  if (!isAuthenticated || !customer || !authReady) {
    return (
      <Layout>
        <div className="flex min-h-[65vh] items-center justify-center bg-[#faf5ec] px-4">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#e2d4be] border-t-[var(--site-primary)]" />
            <p className="text-xs font-semibold text-[var(--site-muted)]">Loading your account…</p>
          </div>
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
              const badgeCount = badges?.[key];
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
                    const badgeCount = badges?.[key];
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
