'use client';

import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { TagIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { CouponService, type CouponValidateResponse } from '@/services/coupon.service';
import { formatCurrency } from '@/lib/utils';
import { getErrorMessage } from '@/lib/errors';

/** Code copied from the promo bar / popup, offered here as a suggestion. */
export const PENDING_COUPON_KEY = 'kv_pending_coupon';

export default function CouponField({
  subtotal,
  customerEmail,
  applied,
  onApplied,
}: {
  subtotal: number;
  customerEmail: string;
  applied: CouponValidateResponse | null;
  onApplied: (coupon: CouponValidateResponse | null) => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const pending = window.localStorage.getItem(PENDING_COUPON_KEY);
      if (pending) setCode(pending);
    } catch {
      // ignore
    }
  }, []);

  // A changed subtotal can invalidate a minimum-order coupon: drop it so the
  // shopper re-applies against the new amount.
  useEffect(() => {
    if (applied?.valid && applied.final_amount !== undefined && applied.discount_amount !== undefined) {
      const appliedSubtotal = applied.final_amount + applied.discount_amount;
      if (Math.abs(appliedSubtotal - subtotal) > 0.009) onApplied(null);
    }
  }, [subtotal, applied, onApplied]);

  const apply = async () => {
    const value = code.trim().toUpperCase();
    if (!value) return;
    setBusy(true);
    try {
      const result = await CouponService.validateCoupon({ code: value, order_amount: subtotal, customer_email: customerEmail || '' });
      if (result.valid) {
        onApplied({ ...result, code: result.code || value });
        toast.success(`Coupon ${value} applied`);
        try {
          window.localStorage.removeItem(PENDING_COUPON_KEY);
        } catch {
          // ignore
        }
      } else {
        onApplied(null);
        toast.error(result.message || 'This coupon cannot be used');
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not check this coupon'));
    } finally {
      setBusy(false);
    }
  };

  if (applied?.valid) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-emerald-800">
          <TagIcon className="h-4 w-4" /> {applied.code}
          {applied.discount_amount ? <span className="font-normal">(−{formatCurrency(applied.discount_amount)})</span> : null}
        </span>
        <button type="button" onClick={() => onApplied(null)} className="text-emerald-800 hover:text-emerald-950" aria-label="Remove coupon">
          <XMarkIcon className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <label htmlFor="coupon-code" className="sr-only">Coupon code</label>
      <input
        id="coupon-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void apply();
          }
        }}
        placeholder="Coupon code"
        autoComplete="off"
        className="site-input min-w-0 flex-1 px-3 py-2 text-sm uppercase"
      />
      <button type="button" onClick={() => void apply()} disabled={busy || !code.trim()} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50">
        {busy ? '…' : 'Apply'}
      </button>
    </div>
  );
}
