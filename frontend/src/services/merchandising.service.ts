import { apiClient } from '@/lib/api';
import type { APIResponse, ProductPromotion } from '@/types';

export type DiscountType = 'percent' | 'fixed';
export type PromotionScope = 'all' | 'categories' | 'brands' | 'products';
export type PromotionStatus = 'live' | 'scheduled' | 'ended' | 'disabled';

export interface PromotionTargets {
  category_ids: number[];
  product_ids: number[];
  brands: string[];
  exclude_product_ids: number[];
}

export interface Promotion {
  id: number;
  name: string;
  label: string;
  discount_type: DiscountType;
  discount_value: number;
  scope: PromotionScope;
  targets: PromotionTargets;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  priority: number;
  show_countdown: boolean;
  status?: PromotionStatus;
  product_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MerchAnnouncement {
  enabled: boolean;
  text: string;
  link_url: string;
  link_text: string;
  coupon_code: string;
  background: string;
  text_color: string;
  dismissible: boolean;
  countdown_to: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

export interface MerchPopup {
  enabled: boolean;
  title: string;
  body: string;
  image_url: string;
  coupon_code: string;
  button_text: string;
  button_url: string;
  delay_seconds: number;
  frequency_days: number;
  pages: 'all' | 'home';
  starts_at: string | null;
  ends_at: string | null;
  version: number;
}

export interface MerchProductBlock {
  enabled: boolean;
  title: string;
  subtitle: string;
  mode: 'auto' | 'manual' | '';
  product_ids: number[];
  limit: number;
}

export interface MerchSettings {
  announcement: MerchAnnouncement;
  popup: MerchPopup;
  home: {
    hero_product_ids: number[];
    fan_favourites: MerchProductBlock;
    sale: MerchProductBlock;
    shelf_pins: Record<string, number[]>;
  };
}

export interface MerchCard {
  id: number;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  category_id: number;
  category_name: string;
  image: string;
  price: number;
  compare_price: number | null;
  effective_price: number;
  promotion?: ProductPromotion;
  promotion_name?: string;
  stock_quantity: number;
  is_active: boolean;
  is_featured: boolean;
  seo_noindex: boolean;
  variant_count: number;
  in_hero: boolean;
  in_sale: boolean;
  pinned_shelves: string[];
  updated_at: string;
}

export interface BoardPage {
  data: MerchCard[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PromotionPreview {
  product_count: number;
  samples: Array<{ id: number; name: string; sku: string; image: string; price: number; discounted_price: number }>;
}

export interface ProductPricingInfo {
  product_id: number;
  price: number;
  compare_price: number | null;
  effective_price: number;
  promotion: ProductPromotion | null;
  matches: Array<{
    id: number;
    name: string;
    label: string;
    scope: PromotionScope;
    discount_type: DiscountType;
    discount_value: number;
    status: PromotionStatus;
    starts_at: string | null;
    ends_at: string | null;
    price: number;
  }>;
  variants: Array<{ id: number; name: string; price: number; effective_price: number; is_active: boolean }>;
}

export type BoardAction =
  | 'fan_add'
  | 'fan_remove'
  | 'hero_set'
  | 'sale_add'
  | 'sale_remove'
  | 'pin_add'
  | 'pin_remove'
  | 'promotion_add'
  | 'promotion_remove';

function unwrap<T>(res: { data: APIResponse<T> }, fallback: string): T {
  if (res.data.success) return res.data.data as T;
  throw new Error(res.data.message || fallback);
}

export const MerchandisingService = {
  async getSettings() {
    return unwrap(
      await apiClient.get<APIResponse<{ settings: MerchSettings; updated_at: string | null; warnings: string[] }>>('/admin/merchandising'),
      'Failed to load marketing settings',
    );
  },
  async saveSettings(settings: MerchSettings) {
    return unwrap(
      await apiClient.put<APIResponse<{ settings: MerchSettings; warnings: string[] }>>('/admin/merchandising', settings),
      'Failed to save',
    );
  },
  async lookup(ids: number[]): Promise<MerchCard[]> {
    if (ids.length === 0) return [];
    return unwrap(await apiClient.post<APIResponse<MerchCard[]>>('/admin/merchandising/lookup', { ids }), 'Failed to load products') || [];
  },
  async board(params: Record<string, string | number | undefined>): Promise<BoardPage> {
    return unwrap(await apiClient.get<APIResponse<BoardPage>>('/admin/merchandising/board', { params }), 'Failed to load products');
  },
  async boardAction(action: BoardAction, ids: number[], extra: { shelf_id?: string; promotion_id?: number } = {}) {
    return unwrap(
      await apiClient.post<APIResponse<{ settings?: MerchSettings }>>('/admin/merchandising/board/action', { action, ids, ...extra }),
      'Action failed',
    );
  },
  async brands(): Promise<Array<{ brand: string; count: number }>> {
    return unwrap(await apiClient.get<APIResponse<Array<{ brand: string; count: number }>>>('/admin/merchandising/brands'), 'Failed') || [];
  },
  async productPricing(id: number): Promise<ProductPricingInfo> {
    return unwrap(await apiClient.get<APIResponse<ProductPricingInfo>>(`/admin/merchandising/products/${id}/pricing`), 'Failed to load pricing');
  },
  async listPromotions(): Promise<Promotion[]> {
    return unwrap(await apiClient.get<APIResponse<Promotion[]>>('/admin/promotions'), 'Failed to load promotions') || [];
  },
  async previewPromotion(p: Partial<Promotion>): Promise<PromotionPreview> {
    return unwrap(await apiClient.post<APIResponse<PromotionPreview>>('/admin/promotions/preview', p), 'Preview failed');
  },
  async createPromotion(p: Partial<Promotion>): Promise<Promotion> {
    return unwrap(await apiClient.post<APIResponse<Promotion>>('/admin/promotions', p), 'Failed to create promotion');
  },
  async updatePromotion(id: number, p: Partial<Promotion>): Promise<Promotion> {
    return unwrap(await apiClient.put<APIResponse<Promotion>>(`/admin/promotions/${id}`, p), 'Failed to update promotion');
  },
  async deletePromotion(id: number) {
    return unwrap(await apiClient.delete<APIResponse<unknown>>(`/admin/promotions/${id}`), 'Failed to delete promotion');
  },
};

export function emptyPromotion(): Promotion {
  return {
    id: 0,
    name: '',
    label: '',
    discount_type: 'percent',
    discount_value: 10,
    scope: 'products',
    targets: { category_ids: [], product_ids: [], brands: [], exclude_product_ids: [] },
    starts_at: null,
    ends_at: null,
    is_active: true,
    priority: 0,
    show_countdown: false,
  };
}
