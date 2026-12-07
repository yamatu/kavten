'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PayPalScriptProvider, PayPalButtons, usePayPalScriptReducer } from '@paypal/react-paypal-js';
import type { PayPalScriptOptions } from '@paypal/paypal-js';
import { toast } from 'react-hot-toast';
import { ShieldCheckIcon, LockClosedIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PayPalService } from '@/services/paypal.service';
import { OrderService } from '@/services/order.service';
import type { Order } from '@/types';

interface PayPalCheckoutProps {
  /** Internal order id. The backend decides the amount for this order. */
  orderId: number;
  /** Unguessable order number required by the backend to authorize PayPal session creation. */
  orderNumber: string;
  /** Display-only amount; the server value is authoritative. */
  amount: number;
  currency?: string;
  onSuccess: (order: Order) => void;
  onError: (error: unknown) => void;
  disabled?: boolean;
}

type PayPalPublicConfig = {
  enabled: boolean;
  mode: 'sandbox' | 'live';
  client_id: string;
  currency: string;
};

function PayPalButtonsWrapper({
  orderId,
  orderNumber,
  currency = 'USD',
  onSuccess,
  onError,
  disabled,
  onRetry,
}: PayPalCheckoutProps & { onRetry: () => void }) {
  const creatingRef = useRef(false);
  const [{ isPending, isRejected }] = usePayPalScriptReducer();

  if (isPending) {
    return (
      <div className="space-y-3 py-2">
        <div className="h-12 w-full rounded-xl bg-amber-100/70 animate-pulse flex items-center justify-center text-xs font-semibold text-amber-900">
          Loading secure PayPal buttons...
        </div>
        <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (isRejected) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center space-y-3">
        <p className="text-sm font-semibold text-red-800">
          Could not load the PayPal payment SDK.
        </p>
        <p className="text-xs text-red-700">
          Please check your network connection or disable ad-blockers for paypal.com, then retry.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
        >
          <ArrowPathIcon className="h-4 w-4" />
          Retry Loading PayPal
        </button>
      </div>
    );
  }

  return (
    <PayPalButtons
      disabled={disabled}
      forceReRender={[orderId, orderNumber, currency, disabled]}
      createOrder={async () => {
        if (creatingRef.current) {
          throw new Error('Order creation already in progress');
        }
        creatingRef.current = true;
        try {
          const session = await OrderService.createPayPalOrder(orderId, orderNumber);
          return session.paypal_order_id;
        } catch (error) {
          console.error('PayPal create order error:', error);
          toast.error('Could not start PayPal payment. Please try again.');
          throw error;
        } finally {
          creatingRef.current = false;
        }
      }}
      onApprove={async (data) => {
        try {
          if (!data.orderID) {
            throw new Error('PayPal did not return an order id');
          }
          const order = await OrderService.capturePayPalOrder(orderId, data.orderID);
          onSuccess(order);
        } catch (error) {
          console.error('PayPal capture error:', error);
          onError(error);
          toast.error('Payment capture failed. Please try again.');
        }
      }}
      onError={(error) => {
        console.error('PayPal error:', error);
        onError(error);
        toast.error('PayPal error occurred. Please try again.');
      }}
      onCancel={() => {
        toast('Payment window closed — you can try again anytime.');
      }}
      style={{
        layout: 'vertical',
        color: 'gold',
        shape: 'pill',
        label: 'paypal',
        height: 46,
      }}
    />
  );
}

export default function PayPalCheckout(props: PayPalCheckoutProps) {
  const { amount, currency = 'USD' } = props;

  const [config, setConfig] = useState<PayPalPublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cfg = await PayPalService.getPublicConfig();
        if (!alive) return;
        setConfig(cfg);
      } catch (e: unknown) {
        if (!alive) return;
        console.error('Failed to load PayPal config:', e);
        setConfig({ enabled: false, mode: 'sandbox', client_id: '', currency: 'USD' });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [retryNonce]);

  const options = useMemo(() => {
    const clientId = config?.client_id || '';
    const cur = (currency || config?.currency || 'USD').toUpperCase();
    const opts: PayPalScriptOptions = {
      clientId,
      currency: cur,
      intent: 'capture',
      components: 'buttons',
      enableFunding: 'venmo,paylater,card',
      disableFunding: 'credit',
    };
    return opts;
  }, [config?.client_id, config?.currency, currency]);

  if (!amount || amount <= 0) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
        <div className="text-red-800 text-sm font-medium">
          Invalid payment amount. Please refresh and try again.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 py-2">
        <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-xs font-medium text-slate-500">
          Initializing secure PayPal gateway...
        </div>
      </div>
    );
  }

  if (!config?.enabled || !config.client_id) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2">
        <div className="text-amber-900 font-semibold text-sm">
          Online Payment Temporarily Unavailable
        </div>
        <div className="text-amber-800 text-xs">
          Please contact <a href="mailto:service@kavten.com" className="underline font-bold">service@kavten.com</a> to complete your order.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {config.mode === 'sandbox' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <span className="font-bold">PayPal Sandbox Test Mode</span>
          <span className="text-amber-800">No real funds will be charged</span>
        </div>
      )}

      <div className="rounded-xl border border-[#e6dccd] bg-[#faf7f2] px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">Amount Due</p>
          <p className="text-xl font-extrabold text-[var(--site-ink)] tabular-nums">
            ${amount.toFixed(2)} <span className="text-xs font-bold text-slate-500">{currency.toUpperCase()}</span>
          </p>
        </div>
        <div className="text-right text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700">PayPal &amp; Credit / Debit Card</p>
          <p>Instant confirmation</p>
        </div>
      </div>

      <PayPalScriptProvider key={`${options.clientId}-${retryNonce}`} options={options}>
        <PayPalButtonsWrapper {...props} onRetry={() => setRetryNonce((n) => n + 1)} />
      </PayPalScriptProvider>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <LockClosedIcon className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>256-bit TLS Encrypted</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ShieldCheckIcon className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>PayPal Buyer Protection</span>
        </div>
      </div>
    </div>
  );
}
