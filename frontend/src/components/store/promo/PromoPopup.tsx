'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import type { PublicPopup } from '@/services/storefront.server';
import { copyCoupon } from './AnnouncementBar';

const SEEN_KEY = 'kv_popup_seen';
const SESSION_KEY = 'kv_popup_session';
// Never interrupt account, cart and payment flows.
const BLOCKED = /\/(checkout|account|login|register|orders|forgot-password|reset-password)(\/|$)/;

function isHomePath(path: string) {
  return /^\/([a-z]{2}(-[a-z]{2})?)?\/?$/i.test(path);
}

function shouldShow(popup: PublicPopup): boolean {
  try {
    if (popup.frequency_days <= 0) {
      return window.sessionStorage.getItem(SESSION_KEY) !== String(popup.version);
    }
    const raw = window.localStorage.getItem(SEEN_KEY);
    if (!raw) return true;
    const seen = JSON.parse(raw) as { v?: number; at?: number };
    if (seen.v !== popup.version) return true;
    return Date.now() - Number(seen.at || 0) > popup.frequency_days * 86400000;
  } catch {
    return true;
  }
}

function markSeen(popup: PublicPopup) {
  try {
    window.sessionStorage.setItem(SESSION_KEY, String(popup.version));
    window.localStorage.setItem(SEEN_KEY, JSON.stringify({ v: popup.version, at: Date.now() }));
  } catch {
    // ignore
  }
}

/** Promotional popup, shown after a delay and at most once per configured period. */
export default function PromoPopup({ popup }: { popup: PublicPopup }) {
  const pathname = usePathname() || '/';
  const { href, t } = usePublicI18n();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const allowedHere = !BLOCKED.test(pathname) && (popup.pages !== 'home' || isHomePath(pathname));

  useEffect(() => {
    if (!allowedHere || !shouldShow(popup)) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
      markSeen(popup);
    }, Math.max(0, popup.delay_seconds) * 1000);
    return () => window.clearTimeout(timer);
  }, [popup, allowedHere]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    // Lock page scroll behind the dialog (mobile browsers scroll the page otherwise).
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  const link = popup.button_url ? (popup.button_url.startsWith('/') ? href(popup.button_url) : popup.button_url) : '';

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-popup-title"
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border-2 border-[var(--site-ink)] bg-white text-[var(--site-ink)] shadow-[8px_8px_0_rgba(31,27,24,0.25)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-1.5 text-gray-700 shadow hover:bg-white"
          aria-label={t('store.promo.close')}
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
        {popup.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={popup.image_url} alt="" className="h-40 w-full bg-[var(--site-cream)] object-cover sm:h-48" loading="lazy" />
        ) : null}
        <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <h2 id="promo-popup-title" className="kv-display text-2xl font-extrabold">{popup.title}</h2>
          {popup.body ? <p className="mt-2 whitespace-pre-line text-[15px] text-[var(--site-muted)]">{popup.body}</p> : null}
          {popup.coupon_code ? (
            <button
              type="button"
              onClick={() => copyCoupon(popup.coupon_code, t('store.promo.copied', { code: popup.coupon_code }))}
              className="mx-auto mt-4 flex items-center gap-2 rounded-lg border-2 border-dashed border-[var(--site-primary)] bg-[var(--site-cream)] px-4 py-2 font-mono text-lg font-extrabold tracking-widest text-[var(--site-primary)] hover:bg-white"
              title={t('store.promo.copyTitle')}
            >
              {popup.coupon_code}
              <span className="font-sans text-xs font-semibold tracking-normal text-[var(--site-muted)]">{t('store.promo.copy')}</span>
            </button>
          ) : null}
          {link ? (
            <Link href={link} onClick={() => setOpen(false)} className="kv-btn kv-btn-red mt-5 w-full justify-center">
              {popup.button_text || t('store.promo.shopNow')}
            </Link>
          ) : null}
          <button type="button" onClick={() => setOpen(false)} className="mt-3 text-sm text-[var(--site-muted)] underline-offset-2 hover:underline">
            {t('store.promo.noThanks')}
          </button>
        </div>
      </div>
    </div>
  );
}
