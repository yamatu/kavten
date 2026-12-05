'use client';

import { useState } from 'react';
import { BellAlertIcon, CheckCircleIcon, NoSymbolIcon } from '@heroicons/react/24/outline';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { StockNotifyService } from '@/services/stock-notify.service';
import { getErrorMessage } from '@/lib/errors';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface BackInStockFormProps {
  productId: number;
  variantId?: number | null;
  /** DOM id so the phone sticky bar can scroll to the form. */
  anchorId?: string;
  /** When set, a full-width WhatsApp option is shown at the bottom of the card. */
  onWhatsApp?: () => void;
}

/**
 * Sold-out notice plus a "notify me when it's back" email signup. Shown in
 * place of the buy buttons; checkout also rejects sold-out items server-side.
 */
export default function BackInStockForm({ productId, variantId, anchorId = 'back-in-stock', onWhatsApp }: BackInStockFormProps) {
  const { t, locale } = usePublicI18n();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'already' | 'instock'>('idle');
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError(t('store.stock.notifyInvalid'));
      return;
    }
    setError('');
    setState('sending');
    try {
      const result = await StockNotifyService.subscribe(productId, value, variantId, locale);
      setState(result === 'already_subscribed' ? 'already' : result === 'in_stock' ? 'instock' : 'done');
    } catch (err) {
      setState('idle');
      const message = getErrorMessage(err, '');
      setError(message && !/^Request failed/i.test(message) ? message : t('store.stock.notifyError'));
    }
  };

  const finished = state === 'done' || state === 'already' || state === 'instock';

  return (
    <section
      id={anchorId}
      aria-labelledby={`${anchorId}-title`}
      className="scroll-mt-40 w-full rounded-2xl border-2 border-[var(--site-ink)] bg-white p-4 shadow-[2px_2px_0_var(--site-ink)] sm:basis-full sm:p-5"
    >
      <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[var(--site-primary)]">
        <NoSymbolIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {t('store.stock.unavailableTitle')}
      </p>
      <p className="mt-1 text-sm text-slate-600">{t('store.stock.unavailableText')}</p>

      <div className="mt-3 border-t-2 border-dashed border-slate-200 pt-3">
        <h3 id={`${anchorId}-title`} className="flex items-center gap-2 text-base font-extrabold text-[var(--site-ink)]">
          <BellAlertIcon className="h-5 w-5 shrink-0 text-[var(--site-accent)]" aria-hidden="true" />
          {t('store.stock.notifyTitle')}
        </h3>

        {finished ? (
          <p role="status" className="mt-2 flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm font-semibold text-green-800">
            <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {state === 'already'
                ? t('store.stock.notifyAlready')
                : state === 'instock'
                  ? t('store.stock.notifyInStock')
                  : t('store.stock.notifyDone', { email: email.trim() })}
            </span>
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-600">{t('store.stock.notifyText')}</p>
            <form onSubmit={submit} noValidate className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label htmlFor={`${anchorId}-email`} className="sr-only">{t('store.stock.emailPlaceholder')}</label>
              <input
                id={`${anchorId}-email`}
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                placeholder={t('store.stock.emailPlaceholder')}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${anchorId}-error` : undefined}
                className="site-input min-w-0 flex-1 rounded-full border-2 border-[var(--site-ink)] px-4 py-2.5 text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={state === 'sending'}
                className="site-primary-action shrink-0 justify-center px-5 py-2.5 text-sm disabled:cursor-wait disabled:opacity-70"
              >
                <BellAlertIcon className="mr-1.5 h-5 w-5" aria-hidden="true" />
                {state === 'sending' ? t('store.stock.notifySending') : t('store.stock.notifyButton')}
              </button>
            </form>
            {error ? (
              <p id={`${anchorId}-error`} role="alert" className="mt-2 text-sm font-semibold text-[var(--site-primary)]">{error}</p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">{t('store.stock.privacy')}</p>
            )}
          </>
        )}
      </div>

      {onWhatsApp ? (
        <div className="mt-4">
          <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wide text-slate-400" aria-hidden="true">
            <span className="h-px flex-1 bg-slate-200" />
            {t('store.stock.or')}
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <button
            type="button"
            onClick={onWhatsApp}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#1da851] bg-[#effbf3] px-5 py-2.5 text-sm font-extrabold text-[#128c3e] transition-colors duration-200 hover:bg-[#25D366] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            {t('store.stock.whatsappAsk')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
