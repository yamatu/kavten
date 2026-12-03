'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import type { PublicAnnouncement } from '@/services/storefront.server';
import PromoCountdown from './PromoCountdown';
import { PENDING_COUPON_KEY } from '@/components/checkout/CouponField';

const DISMISS_KEY = 'kv_bar_dismissed';

function barSignature(a: PublicAnnouncement) {
  return `${a.text}|${a.coupon_code}|${a.link_url}`;
}

export function copyCoupon(code: string, message?: string) {
  try {
    window.localStorage.setItem(PENDING_COUPON_KEY, code);
  } catch {
    // ignore
  }
  const done = () => toast.success(message || `Code ${code} copied – it will be filled in at checkout`);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(code).then(done, done);
  } else {
    done();
  }
}

/** Site-wide announcement bar (server-rendered, so it causes no layout shift). */
export default function AnnouncementBar({ announcement }: { announcement: PublicAnnouncement }) {
  const pathname = usePathname() || '';
  const { href, t } = usePublicI18n();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!announcement.dismissible) return;
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === barSignature(announcement)) setDismissed(true);
    } catch {
      // ignore
    }
  }, [announcement]);

  // Keep checkout focused on payment.
  if (dismissed || /\/checkout(\/|$)/.test(pathname)) return null;

  const link = announcement.link_url
    ? announcement.link_url.startsWith('/')
      ? href(announcement.link_url)
      : announcement.link_url
    : '';
  const external = link.startsWith('http');

  return (
    <div
      className="relative z-[45] px-10 py-2 text-center text-[13px] font-semibold leading-snug sm:text-sm"
      style={{ background: announcement.background, color: announcement.text_color }}
      role="region"
      aria-label={t('store.promo.region')}
    >
      <span>{announcement.text}</span>
      {announcement.countdown_to ? (
        <PromoCountdown to={announcement.countdown_to} prefix={`· ${t('store.promo.endsIn')}`} className="ml-2 font-bold" />
      ) : null}
      {announcement.coupon_code ? (
        <button
          type="button"
          onClick={() => copyCoupon(announcement.coupon_code, t('store.promo.copied', { code: announcement.coupon_code }))}
          className="ml-2 inline-flex items-center rounded border border-current border-dashed px-1.5 py-0.5 font-mono text-xs font-bold tracking-wider hover:opacity-80"
          title={t('store.promo.copyTitle')}
        >
          {announcement.coupon_code}
        </button>
      ) : null}
      {link ? (
        external ? (
          <a href={link} className="ml-2 underline underline-offset-2 hover:opacity-80" rel="noopener">
            {announcement.link_text || t('store.promo.shopNow')} →
          </a>
        ) : (
          <Link href={link} className="ml-2 underline underline-offset-2 hover:opacity-80">
            {announcement.link_text || t('store.promo.shopNow')} →
          </Link>
        )
      ) : null}
      {announcement.dismissible ? (
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            try {
              window.localStorage.setItem(DISMISS_KEY, barSignature(announcement));
            } catch {
              // ignore
            }
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:opacity-70"
          aria-label={t('store.promo.dismiss')}
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
