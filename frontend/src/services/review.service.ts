import { apiClient } from '@/lib/api';
import type { APIResponse, PaginationResponse, ProductReview, ProductReviewStatus } from '@/types';

export interface ReviewEligibility {
  product_id: number;
  eligible: boolean;
  reason?: 'no_purchase' | 'already_reviewed';
  default_name: string;
  orders: Array<{ id: number; order_number: string; created_at: string }>;
  review?: ProductReview;
}

export interface CreateReviewRequest {
  product_id: number;
  rating: number;
  customer_name?: string;
  review_title?: string;
  review_content: string;
  images?: string[];
  turnstile_token?: string;
}

export interface AdminReviewFilters {
  page?: number;
  page_size?: number;
  status?: ProductReviewStatus | '';
  rating?: number | '';
  search?: string;
  product_id?: number;
}

export interface AdminReviewList extends PaginationResponse<ProductReview> {
  status_counts: Record<ProductReviewStatus, number>;
}

export const REVIEW_SOURCES = ['email', 'ebay', 'whatsapp', 'phone', 'offline', 'other'] as const;
export type ReviewSource = (typeof REVIEW_SOURCES)[number];

export interface AdminReviewCreate {
  sku: string;
  customer_name: string;
  rating: number;
  review_title?: string;
  review_content: string;
  images?: string[];
  source?: ReviewSource | '';
  order_number?: string;
  status?: ProductReviewStatus;
  review_date?: string;
}

export interface AdminReviewUpdate {
  customer_name?: string;
  rating?: number;
  review_title?: string;
  review_content?: string;
  images?: string[];
  status?: ProductReviewStatus;
  is_verified?: boolean;
}

export interface GuestReviewCodeResult {
  order_number: string;
  customer_name: string;
  masked_email: string;
}

export interface GuestReviewSubmitRequest {
  product_id: number;
  order_number: string;
  email: string;
  code: string;
  rating: number;
  customer_name?: string;
  review_title?: string;
  review_content: string;
  images?: string[];
  turnstile_token?: string;
}

export interface VerifiedReviewSubmitResult {
  review: ProductReview;
  has_account: boolean;
  order_number: string;
}

export interface ReviewInviteItem {
  product_id: number;
  name: string;
  sku: string;
  slug: string;
  image_url?: string;
  variant_name?: string;
  already_reviewed: boolean;
  review_status?: ProductReviewStatus;
  existing_rating?: number;
}

export interface ReviewInviteInfo {
  order_number: string;
  order_date: string;
  customer_name: string;
  masked_email: string;
  has_account: boolean;
  expires_at: string;
  items: ReviewInviteItem[];
}

export interface InviteReviewSubmitRequest {
  product_id: number;
  rating: number;
  customer_name?: string;
  review_title?: string;
  review_content: string;
  images?: string[];
  turnstile_token?: string;
}

export interface AdminReviewInviteDispatchResult {
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  invite_url: string;
  expires_at: string;
  email_sent: boolean;
  email_error?: string;
}

export function parseReviewImages(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((u): u is string => typeof u === 'string' && u.trim().startsWith('/uploads/reviews/'));
  }
  const s = raw.trim();
  if (!s || s === '[]') return [];
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) {
      return parsed.filter((u): u is string => typeof u === 'string' && u.trim().startsWith('/uploads/reviews/'));
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function unwrap<T>(res: { data: APIResponse<T> }, fallback: string): T {
  if (res.data.success && res.data.data !== undefined) return res.data.data;
  throw new Error(res.data.message || res.data.error || fallback);
}

export class ReviewService {
  static async getEligibility(productId: number): Promise<ReviewEligibility> {
    const res = await apiClient.get<APIResponse<ReviewEligibility>>('/customer/reviews/eligibility', {
      params: { product_id: productId },
    });
    return unwrap(res, 'Failed to check review eligibility');
  }

  static async getMyReviews(): Promise<ProductReview[]> {
    const res = await apiClient.get<APIResponse<ProductReview[]>>('/customer/reviews');
    return unwrap(res, 'Failed to load reviews') || [];
  }

  static async create(payload: CreateReviewRequest): Promise<ProductReview> {
    const res = await apiClient.post<APIResponse<ProductReview>>('/customer/reviews', payload);
    return unwrap(res, 'Failed to submit review');
  }

  static async uploadImage(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiClient.post<APIResponse<{ url: string }>>('/customer/reviews/images', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrap(res, 'Failed to upload photo').url;
  }

  static async uploadPublicImage(
    file: File,
    proof: { invite_token?: string; product_id?: number; order_number?: string; email?: string }
  ): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    if (proof.invite_token) fd.append('invite_token', proof.invite_token);
    if (proof.product_id) fd.append('product_id', String(proof.product_id));
    if (proof.order_number) fd.append('order_number', proof.order_number);
    if (proof.email) fd.append('email', proof.email);
    const res = await apiClient.post<APIResponse<{ url: string }>>('/public/reviews/images', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrap(res, 'Failed to upload photo').url;
  }

  static async adminUploadImage(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiClient.post<APIResponse<{ url: string }>>('/admin/reviews/images', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrap(res, 'Failed to upload photo').url;
  }

  static async guestRequestCode(payload: {
    product_id: number;
    order_number: string;
    email: string;
  }): Promise<GuestReviewCodeResult> {
    const res = await apiClient.post<APIResponse<GuestReviewCodeResult>>('/public/reviews/guest/request-code', payload);
    return unwrap(res, 'Failed to send verification code');
  }

  static async guestSubmit(payload: GuestReviewSubmitRequest): Promise<VerifiedReviewSubmitResult> {
    const res = await apiClient.post<APIResponse<VerifiedReviewSubmitResult>>('/public/reviews/guest/submit', payload);
    return unwrap(res, 'Failed to submit review');
  }

  static async getInvite(token: string): Promise<ReviewInviteInfo> {
    const res = await apiClient.get<APIResponse<ReviewInviteInfo>>(`/public/reviews/invite/${encodeURIComponent(token)}`, {
      silentStatuses: [404, 410],
    });
    return unwrap(res, 'Review link is invalid or expired');
  }

  static async submitInvite(token: string, payload: InviteReviewSubmitRequest): Promise<VerifiedReviewSubmitResult> {
    const res = await apiClient.post<APIResponse<VerifiedReviewSubmitResult>>(
      `/public/reviews/invite/${encodeURIComponent(token)}`,
      payload
    );
    return unwrap(res, 'Failed to submit review');
  }

  static async adminSendOrderInvite(orderId: number): Promise<AdminReviewInviteDispatchResult> {
    const res = await apiClient.post<APIResponse<AdminReviewInviteDispatchResult>>(`/admin/orders/${orderId}/review-invite`);
    return unwrap(res, 'Failed to send review invite');
  }

  static async adminList(filters: AdminReviewFilters = {}): Promise<AdminReviewList> {
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '' && value !== undefined && value !== null) params[key] = value as string | number;
    }
    const res = await apiClient.get<APIResponse<AdminReviewList>>('/admin/reviews', { params });
    return unwrap(res, 'Failed to load reviews');
  }

  static async adminCreate(payload: AdminReviewCreate): Promise<ProductReview> {
    const res = await apiClient.post<APIResponse<ProductReview>>('/admin/reviews', payload);
    return unwrap(res, 'Failed to add review');
  }

  static async adminUpdate(id: number, payload: AdminReviewUpdate): Promise<ProductReview> {
    const res = await apiClient.put<APIResponse<ProductReview>>(`/admin/reviews/${id}`, payload);
    return unwrap(res, 'Failed to save review');
  }

  static async adminBulkStatus(ids: number[], status: ProductReviewStatus): Promise<void> {
    const res = await apiClient.post<APIResponse<{ updated: number }>>('/admin/reviews/bulk-status', { ids, status });
    unwrap(res, 'Failed to update reviews');
  }

  static async adminDelete(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<null>>(`/admin/reviews/${id}`);
    if (!res.data.success) throw new Error(res.data.message || 'Failed to delete review');
  }
}
