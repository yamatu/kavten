import type { Category, Product } from '@/types';
import type { ProductFacets } from '@/services/product.service';

const apiBase = () => `${(process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '')}/api/v1/public`;

async function getJSON<T>(path: string, tags: string[]): Promise<T | null> {
  try {
    const res = await fetch(`${apiBase()}${path}`, {
      next: { revalidate: 300, tags },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: T };
    return json.success === false ? null : (json.data ?? null);
  } catch (error) {
    // The Docker build has no backend; the first runtime request refills the cache.
    if (process.env.NEXT_PHASE === 'phase-production-build') return null;
    console.error('storefront fetch failed', path, error);
    return null;
  }
}

export async function getStoreCategoryTree(): Promise<Category[]> {
  return (await getJSON<Category[]>('/categories', ['categories'])) || [];
}

export type StoreProductPage = { data: Product[]; total: number; page: number; page_size: number; total_pages: number };

export async function getStoreProducts(params: Record<string, string | number>): Promise<StoreProductPage> {
  const entries = Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null);
  const qs = new URLSearchParams({ is_active: 'true', ...Object.fromEntries(entries.map(([k, v]) => [k, String(v)])) });
  const page = await getJSON<Partial<StoreProductPage>>(`/products?${qs.toString()}`, ['all-products']);
  return {
    data: (page?.data || []).map(toCardProduct),
    total: page?.total || 0,
    page: page?.page || 1,
    page_size: page?.page_size || Number(params.page_size) || 0,
    total_pages: page?.total_pages || 0,
  };
}

// Cards are client components, so every field passed in is serialized into
// the HTML. Keep only what the card renders.
function toCardProduct(product: Product): Product {
  const images = Array.isArray(product.image_urls) ? product.image_urls.slice(0, 2) : [];
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    slug: product.slug,
    short_description: product.short_description,
    price: product.price,
    compare_price: product.compare_price,
    stock_quantity: product.stock_quantity,
    brand: product.brand,
    is_featured: product.is_featured,
    is_active: product.is_active,
    category_id: product.category_id,
    image_urls: images,
    translations: product.translations,
    promotion: product.promotion ?? null,
  } as Product;
}

export type PublicAnnouncement = {
  enabled: boolean;
  text: string;
  link_url: string;
  link_text: string;
  coupon_code: string;
  background: string;
  text_color: string;
  dismissible: boolean;
  countdown_to?: string | null;
};

export type PublicPopup = {
  title: string;
  body: string;
  image_url: string;
  coupon_code: string;
  button_text: string;
  button_url: string;
  delay_seconds: number;
  frequency_days: number;
  pages: 'all' | 'home';
  version: number;
};

type BlockHeading = { enabled: boolean; title: string; subtitle: string };

export type PublicMerchandising = {
  announcement: PublicAnnouncement | null;
  popup: PublicPopup | null;
  home: { fan_favourites: BlockHeading; sale: BlockHeading };
};

async function getShortJSON<T>(path: string, tags: string[]): Promise<T | null> {
  try {
    const res = await fetch(`${apiBase()}${path}`, { next: { revalidate: 120, tags }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: T };
    return json.success === false ? null : (json.data ?? null);
  } catch {
    return null;
  }
}

/** Announcement bar + popup + homepage block headings (null when unavailable). */
export async function getMerchandising(): Promise<PublicMerchandising | null> {
  return getShortJSON<PublicMerchandising>('/merchandising', ['merchandising']);
}

export type HomeProductBlocks = {
  hero: Product[];
  fan_favourites: Product[];
  sale: Product[];
  shelf_pins: Record<string, Product[]>;
};

/** Curated homepage products; null when the backend could not be reached. */
export async function getHomeProducts(): Promise<HomeProductBlocks | null> {
  const data = await getJSON<Partial<HomeProductBlocks>>('/merchandising/home-products', ['all-products', 'merchandising']);
  if (!data) return null;
  const pins: Record<string, Product[]> = {};
  for (const [key, items] of Object.entries(data.shelf_pins || {})) pins[key] = (items || []).map(toCardProduct);
  return {
    hero: (data.hero || []).map(toCardProduct),
    fan_favourites: (data.fan_favourites || []).map(toCardProduct),
    sale: (data.sale || []).map(toCardProduct),
    shelf_pins: pins,
  };
}

/** Every discounted product, biggest discount first. */
export async function getDeals(page = 1, pageSize = 24): Promise<StoreProductPage> {
  const data = await getJSON<Partial<StoreProductPage>>(`/merchandising/deals?page=${page}&page_size=${pageSize}`, ['all-products', 'merchandising']);
  return {
    data: (data?.data || []).map(toCardProduct),
    total: data?.total || 0,
    page: data?.page || page,
    page_size: data?.page_size || pageSize,
    total_pages: data?.total_pages || 0,
  };
}

export const EMPTY_PRODUCT_FACETS: ProductFacets = {
  total: 0,
  on_sale: 0,
  featured: 0,
  in_stock: 0,
  price_buckets: [],
  brands: [],
  engine_types: [],
  power_sources: [],
  cylinders: [],
};

export async function getStoreProductFacets(params: {
  category_id?: string | number;
  include_descendants?: boolean;
  search?: string;
} = {}): Promise<ProductFacets> {
  const qs = new URLSearchParams();
  if (params.category_id) qs.set('category_id', String(params.category_id));
  if (params.include_descendants) qs.set('include_descendants', 'true');
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await getJSON<Partial<ProductFacets>>(`/products/facets${suffix}`, ['all-products']);
  return {
    total: data?.total ?? 0,
    on_sale: data?.on_sale ?? 0,
    featured: data?.featured ?? 0,
    in_stock: data?.in_stock ?? 0,
    price_buckets: data?.price_buckets ?? [],
    brands: data?.brands ?? [],
    engine_types: data?.engine_types ?? [],
    power_sources: data?.power_sources ?? [],
    cylinders: data?.cylinders ?? [],
  };
}
