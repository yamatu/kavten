'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FaPaypal } from 'react-icons/fa6';
import BackInStockForm from '@/components/product/BackInStockForm';
import {
  DEFAULT_PUBLIC_PAYMENT_METHODS,
  PaymentMethodService,
  type PaymentMethodPublic,
} from '@/services/payment-method.service';
import { SocialMediaService } from '@/services/social-media.service';

interface ProductPurchaseActionsProps {
  productId: number;
  variantId: number | null;
  canPurchase: boolean;
  canBuy: boolean;
  soldOut: boolean;
  initialPaymentMethods?: PaymentMethodPublic[];
  initialWhatsAppUrl?: string;
  quoteEmailHref: string;
  addToCartLabel: string;
  whatsAppLabel: string;
  emailForQuoteLabel: string;
  payWithPayPalFallbackLabel: string;
  onAddToCart: () => void;
  onExpressPayment: (methodCode: string) => void;
  onWhatsApp: (askRestock?: boolean, configuredUrl?: string) => void;
}

function CartActionIcon() {
  return (
    <svg className="pdp-action-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2.25 3.75a.75.75 0 0 0 0 1.5h1.386c.17 0 .318.114.362.278l2.558 9.592a3.752 3.752 0 0 0-2.806 3.63c0 .414.336.75.75.75h15.75a.75.75 0 0 0 0-1.5H5.378A2.25 2.25 0 0 1 7.5 15h11.218a.75.75 0 0 0 .674-.421 60.358 60.358 0 0 0 2.96-7.228.75.75 0 0 0-.525-.965A60.864 60.864 0 0 0 5.68 4.509l-.232-.867A1.875 1.875 0 0 0 3.636 2.25H2.25v1.5ZM7.5 20.25a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM16.5 20.25a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Z" />
    </svg>
  );
}

function WhatsAppActionIcon() {
  return (
    <svg className="pdp-action-icon text-[#16a34a]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.97.57 3.81 1.56 5.36L2 22l4.78-1.53A9.94 9.94 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2Zm5.82 14.12c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.14.11-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.29-4.91-4.3-5.06-4.5-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.02 2.1 1.34 2.4 1.49.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.49.22.56.34.07.12.07.72-.17 1.4Z" />
    </svg>
  );
}

function EmailActionIcon() {
  return (
    <svg className="pdp-action-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M1.5 8.67v8.58a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3V8.67l-8.928 5.493a3 3 0 0 1-3.144 0L1.5 8.67Z" />
      <path d="M22.5 6.908V6.75a3 3 0 0 0-3-3h-15a3 3 0 0 0-3 3v.158l9.714 5.978a1.5 1.5 0 0 0 1.572 0L22.5 6.908Z" />
    </svg>
  );
}

function PaymentMethodIcon({ iconKey }: { iconKey: string }) {
  switch (iconKey) {
    case 'paypal':
      return <FaPaypal className="pdp-action-icon" aria-hidden="true" />;
    case 'credit_card':
      return (
        <svg className="pdp-action-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M4.5 3.75a3 3 0 0 0-3 3v.75h21v-.75a3 3 0 0 0-3-3h-15Z" />
          <path
            fillRule="evenodd"
            d="M22.5 9.75h-21v7.5a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-7.5Zm-18 3.75a.75.75 0 0 1 .75-.75h6a.75.75 0 0 1 0 1.5h-6a.75.75 0 0 1-.75-.75Zm.75 2.25a.75.75 0 0 0 0 1.5h3a.75.75 0 0 0 0-1.5h-3Z"
            clipRule="evenodd"
          />
        </svg>
      );
    case 'wallet':
      return (
        <svg className="pdp-action-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M2.273 5.625A4.483 4.483 0 0 1 5.25 4.5h13.5c1.141 0 2.183.425 2.977 1.125A3 3 0 0 0 18.75 3H5.25a3 3 0 0 0-2.977 2.625ZM2.273 8.625A4.483 4.483 0 0 1 5.25 7.5h13.5c1.141 0 2.183.425 2.977 1.125A3 3 0 0 0 18.75 6H5.25a3 3 0 0 0-2.977 2.625ZM5.25 9a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h13.5a3 3 0 0 0 3-3v-6a3 3 0 0 0-3-3H15a.75.75 0 0 0-.75.75 2.25 2.25 0 0 1-4.5 0A.75.75 0 0 0 9 9H5.25Z" />
        </svg>
      );
    default:
      return (
        <svg className="pdp-action-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M4.5 3.75a3 3 0 0 0-3 3v.75h21v-.75a3 3 0 0 0-3-3h-15Z" />
          <path
            fillRule="evenodd"
            d="M22.5 9.75h-21v7.5a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-7.5Z"
            clipRule="evenodd"
          />
        </svg>
      );
  }
}

function variantClassName(styleVariant: string): string {
  switch (styleVariant) {
    case 'paypal':
      return 'pdp-action-btn--paypal';
    case 'card':
      return 'pdp-action-btn--card';
    default:
      return 'pdp-action-btn--neutral';
  }
}

export default function ProductPurchaseActions({
  productId,
  variantId,
  canPurchase,
  canBuy,
  soldOut,
  initialPaymentMethods,
  initialWhatsAppUrl,
  quoteEmailHref,
  addToCartLabel,
  whatsAppLabel,
  emailForQuoteLabel,
  payWithPayPalFallbackLabel,
  onAddToCart,
  onExpressPayment,
  onWhatsApp,
}: ProductPurchaseActionsProps) {
  const { data: paymentMethods = initialPaymentMethods ?? DEFAULT_PUBLIC_PAYMENT_METHODS } = useQuery({
    queryKey: ['public', 'payment-methods'],
    queryFn: () => PaymentMethodService.getPublic(),
    initialData: initialPaymentMethods,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const { data: socialMedia } = useQuery({
    queryKey: ['public', 'social-media'],
    queryFn: () => SocialMediaService.getPublic(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const resolvedWhatsAppUrl = String(socialMedia?.whatsapp_url || initialWhatsAppUrl || '').trim();

  const pdpPaymentMethods = useMemo(
    () =>
      (paymentMethods || [])
        .filter((method) => method.show_on_pdp)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [paymentMethods]
  );

  if (canPurchase && soldOut) {
    return (
      <div className="space-y-3">
        <BackInStockForm
          productId={productId}
          variantId={variantId}
          onWhatsApp={() => onWhatsApp(true, resolvedWhatsAppUrl)}
        />
      </div>
    );
  }

  if (!canPurchase) {
    return (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
        <button
          type="button"
          onClick={() => onWhatsApp(false, resolvedWhatsAppUrl)}
          className="pdp-action-btn pdp-action-btn--whatsapp w-full"
        >
          <WhatsAppActionIcon />
          <span>{whatsAppLabel}</span>
        </button>
        <a
          href={quoteEmailHref}
          className="pdp-action-btn pdp-action-btn--neutral w-full"
        >
          <EmailActionIcon />
          <span>{emailForQuoteLabel}</span>
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Row 1: Primary Store Action (Add to Cart) + Support Inquiry (WhatsApp) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
        {canBuy && (
          <button
            type="button"
            onClick={onAddToCart}
            className="pdp-action-btn pdp-action-btn--cart w-full"
          >
            <CartActionIcon />
            <span>{addToCartLabel}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onWhatsApp(false, resolvedWhatsAppUrl)}
          className="pdp-action-btn pdp-action-btn--whatsapp w-full"
        >
          <WhatsAppActionIcon />
          <span>{whatsAppLabel}</span>
        </button>
      </div>

      {/* Row 2: Direct / Express Payment Methods (backend-driven, ready for LianLian Pay etc.) */}
      {canBuy && pdpPaymentMethods.length > 0 && (
        <div className="pdp-payment-group">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-muted)]">
              Express Payment
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              {pdpPaymentMethods.length > 1 ? `${pdpPaymentMethods.length} methods` : 'Direct checkout'}
            </span>
          </div>
          <div
            className={`grid grid-cols-1 gap-2.5 sm:gap-3 ${
              pdpPaymentMethods.length > 1 ? 'sm:grid-cols-2' : ''
            }`}
          >
            {pdpPaymentMethods.map((method) => {
              const label =
                method.display_label?.trim() ||
                (method.code === 'paypal' ? payWithPayPalFallbackLabel : method.name);
              return (
                <button
                  key={method.code}
                  type="button"
                  onClick={() => onExpressPayment(method.code)}
                  aria-label={label}
                  className={`pdp-action-btn ${variantClassName(method.style_variant)} w-full`}
                >
                  <PaymentMethodIcon iconKey={method.icon_key} />
                  <span className="truncate">{label}</span>
                  {method.category === 'card' && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--site-ink)]/20 bg-[var(--site-cream)] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
                      Card
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
