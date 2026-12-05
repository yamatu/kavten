'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRightIcon,
  ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';

export function sanitizeReturnUrl(raw: string | null | undefined, fallback = '/account'): string {
  const value = String(raw || '').trim();
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  return value;
}

interface AuthShowcaseShellProps {
  mode: 'login' | 'register' | 'forgot';
  kicker: string;
  title: string;
  subtitle: string;
  returnUrl?: string;
  children: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: ChatBubbleLeftRightIcon,
    title: 'Builders Community Forum',
    description: 'Share cold-start runs, ask carb & fuel tuning questions, and trade tips with fellow engine builders.',
    href: '/forum',
  },
  {
    icon: TruckIcon,
    title: 'Worldwide Order Tracking',
    description: 'Track every model engine kit, spare part, and international shipment from one place.',
    href: '/track-order',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Privacy-First Profile',
    description: 'Post under a custom forum handle so your real name stays private. Optional fields stay optional.',
    href: null as string | null,
  },
];

export default function AuthShowcaseShell({
  mode,
  kicker,
  title,
  subtitle,
  returnUrl,
  children,
}: AuthShowcaseShellProps) {
  const safeReturn = returnUrl && returnUrl !== '/account' ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '';
  const isCompactMode = mode === 'login' || mode === 'forgot';

  return (
    <section
      className={`kv-auth-shell px-4 sm:px-6 lg:px-8 ${
        isCompactMode
          ? 'flex min-h-[calc(100vh-11rem)] items-center py-14 sm:py-20 lg:py-24'
          : 'py-12 sm:py-16 lg:py-20'
      }`}
    >
      <div
        className={`mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_31rem] lg:gap-12 ${
          isCompactMode ? 'items-center' : 'items-start'
        }`}
      >
        {/* Left editorial showcase */}
        <div className={isCompactMode ? '' : 'lg:sticky lg:top-28 lg:pt-2'}>
          <span className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.09em] text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--site-primary)]" aria-hidden="true" />
            {kicker}
          </span>

          <h1 className="kv-display mt-5 max-w-xl text-3xl font-extrabold leading-[1.12] tracking-tight text-[var(--site-ink)] sm:text-4xl lg:text-[2.65rem]">
            {title}
          </h1>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
            {subtitle}
          </p>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              const inner = (
                <>
                  <span className="kv-auth-highlight-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-[var(--site-ink)] bg-[var(--site-cream)] text-[var(--site-primary)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-[var(--site-ink)]">{item.title}</h2>
                      {item.href ? (
                        <ArrowRightIcon className="kv-auth-highlight-arrow h-3.5 w-3.5 shrink-0 text-[var(--site-primary)] opacity-0 transition-all duration-200" aria-hidden="true" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--site-muted)]">{item.description}</p>
                  </div>
                </>
              );

              return item.href ? (
                <Link key={item.title} href={item.href} className="kv-auth-highlight group flex items-start gap-3.5">
                  {inner}
                </Link>
              ) : (
                <div key={item.title} className="kv-auth-highlight flex items-start gap-3.5">
                  {inner}
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[var(--site-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16a34a]" aria-hidden="true" />
              Free community access
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--site-primary)]" aria-hidden="true" />
              Public forum handle
            </span>
            <Link href="/community-help" className="font-bold text-[var(--site-primary)] underline-offset-4 hover:underline">
              Explore Community &amp; Help →
            </Link>
          </div>
        </div>

        {/* Right interactive auth card */}
        <div className="w-full">
          <div className="kv-auth-card overflow-hidden">
            {mode !== 'forgot' ? (
              <div className="grid grid-cols-2 gap-1.5 border-b-2 border-[var(--site-ink)] bg-[var(--site-cream)] p-1.5">
                <Link
                  href={`/login${safeReturn}`}
                  data-active={mode === 'login' ? 'true' : 'false'}
                  className="kv-auth-tab"
                >
                  Sign In
                </Link>
                <Link
                  href={`/register${safeReturn}`}
                  data-active={mode === 'register' ? 'true' : 'false'}
                  className="kv-auth-tab"
                >
                  Create Account
                </Link>
              </div>
            ) : null}

            <div className="px-5 py-7 sm:px-8 sm:py-8">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
