import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';

export type PaymentMethodCategory = 'express' | 'card' | 'wallet' | 'bank';
export type PaymentMethodIconKey = 'paypal' | 'credit_card' | 'wallet' | 'bank';
export type PaymentMethodStyleVariant = 'paypal' | 'card' | 'neutral';

export interface PaymentMethodPublic {
  code: string;
  name: string;
  display_label: string;
  subtitle: string;
  category: PaymentMethodCategory | string;
  icon_key: PaymentMethodIconKey | string;
  style_variant: PaymentMethodStyleVariant | string;
  show_on_pdp: boolean;
  show_on_checkout: boolean;
  sort_order: number;
}

export interface PaymentMethodAdminConfig extends PaymentMethodPublic {
  id: number;
  enabled: boolean;
  is_implemented: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface UpdatePaymentMethodItem {
  code: string;
  display_label?: string;
  subtitle?: string;
  style_variant?: string;
  enabled?: boolean;
  show_on_pdp?: boolean;
  show_on_checkout?: boolean;
  sort_order?: number;
}

export const DEFAULT_PUBLIC_PAYMENT_METHODS: PaymentMethodPublic[] = [
  {
    code: 'paypal',
    name: 'PayPal',
    display_label: 'Pay with PayPal',
    subtitle: 'Fast & protected PayPal checkout',
    category: 'express',
    icon_key: 'paypal',
    style_variant: 'paypal',
    show_on_pdp: true,
    show_on_checkout: true,
    sort_order: 10,
  },
];

export class PaymentMethodService {
  static async getPublic(): Promise<PaymentMethodPublic[]> {
    const res = await apiClient.get<APIResponse<PaymentMethodPublic[]>>('/public/payment-methods');
    if (res.data.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to load payment methods');
  }

  static async getAdmin(): Promise<PaymentMethodAdminConfig[]> {
    const res = await apiClient.get<APIResponse<PaymentMethodAdminConfig[]>>('/admin/payment-methods');
    if (res.data.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to load payment method settings');
  }

  static async updateAdmin(items: UpdatePaymentMethodItem[]): Promise<PaymentMethodAdminConfig[]> {
    const res = await apiClient.put<APIResponse<PaymentMethodAdminConfig[]>>('/admin/payment-methods', { items });
    if (res.data.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to save payment method settings');
  }
}

export default PaymentMethodService;
