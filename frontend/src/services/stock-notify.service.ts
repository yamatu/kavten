import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';

export type StockNotifyStatus = 'pending' | 'sent' | 'failed';

export interface StockNotifyRow {
  id: number;
  product_id: number;
  variant_id: number | null;
  email: string;
  locale: string;
  status: StockNotifyStatus;
  attempts: number;
  last_error: string;
  notified_at: string | null;
  created_at: string;
  product_name: string;
  product_sku: string;
  product_slug: string;
  product_stock: number;
  variant_name: string;
}

export interface StockNotifyProductRow {
  product_id: number;
  product_name: string;
  product_sku: string;
  product_slug: string;
  product_stock: number;
  pending: number;
}

export interface StockNotifyList {
  items: StockNotifyRow[];
  total: number;
  page: number;
  page_size: number;
  summary: Record<StockNotifyStatus, number>;
  products: StockNotifyProductRow[];
  email_enabled: boolean;
}

export interface StockNotifySendResult {
  sent: number;
  failed: number;
  waiting: number;
}

/** Result of a shopper's signup. */
export type StockNotifySignup = 'subscribed' | 'already_subscribed' | 'in_stock';

function unwrap<T>(res: { data: APIResponse<T> }, fallback: string): T {
  if (res.data.success) return res.data.data as T;
  throw new Error(res.data.message || fallback);
}

export const StockNotifyService = {
  async subscribe(productId: number, email: string, variantId?: number | null, locale?: string): Promise<StockNotifySignup> {
    const res = await apiClient.post<APIResponse<{ status: StockNotifySignup }>>(
      `/public/products/${productId}/stock-notify`,
      { email, variant_id: variantId || null, locale },
      { silentStatuses: [400, 404, 429, 500] },
    );
    return unwrap(res, 'Could not save your request').status;
  },
  async list(params: { status?: string; q?: string; product_id?: number; page?: number; page_size?: number }): Promise<StockNotifyList> {
    return unwrap(await apiClient.get<APIResponse<StockNotifyList>>('/admin/stock-notifications', { params }), 'Failed to load');
  },
  async send(productId?: number): Promise<StockNotifySendResult> {
    return unwrap(
      await apiClient.post<APIResponse<StockNotifySendResult>>('/admin/stock-notifications/send', { product_id: productId || 0 }),
      'Send failed',
    );
  },
  async retry(id: number) {
    return unwrap(await apiClient.post<APIResponse<unknown>>(`/admin/stock-notifications/${id}/retry`), 'Failed');
  },
  async remove(id: number) {
    return unwrap(await apiClient.delete<APIResponse<unknown>>(`/admin/stock-notifications/${id}`), 'Failed');
  },
};
