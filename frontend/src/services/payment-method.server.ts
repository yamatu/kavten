import type { APIResponse } from '@/types';
import {
  DEFAULT_PUBLIC_PAYMENT_METHODS,
  type PaymentMethodPublic,
} from './payment-method.service';

export async function getPublicPaymentMethods(options?: { fresh?: boolean }): Promise<PaymentMethodPublic[]> {
  const backendUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const endpoint = `${backendUrl}/api/v1/public/payment-methods`;
    const response = options?.fresh
      ? await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      : await fetch(endpoint, { next: { revalidate: 300, tags: ['payment-methods'] }, signal: controller.signal });
    if (!response.ok) return DEFAULT_PUBLIC_PAYMENT_METHODS;

    const payload = (await response.json()) as APIResponse<PaymentMethodPublic[]>;
    if (payload.success && Array.isArray(payload.data)) {
      return payload.data;
    }
    return DEFAULT_PUBLIC_PAYMENT_METHODS;
  } catch {
    return DEFAULT_PUBLIC_PAYMENT_METHODS;
  } finally {
    clearTimeout(timeoutId);
  }
}
