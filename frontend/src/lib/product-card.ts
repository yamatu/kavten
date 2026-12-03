import type { Product } from '@/types';

function plainExcerpt(value: unknown, max = 220): string {
  const text = String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Trim a product to the fields that storefront cards, list rows and the cart
 * actually read. Server components pass products to client components, so the
 * whole object (all translations, specs, long HTML descriptions) would otherwise
 * be serialised into every page; on the home page that was ~800 KB of HTML.
 */
export function toCardProduct(product: Product): Product {
  const imageUrls = Array.isArray(product.image_urls) ? product.image_urls.filter(Boolean).slice(0, 2) : [];
  const slim: Partial<Product> = {
    id: product.id,
    sku: product.sku,
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    part_number: product.part_number,
    price: product.price,
    compare_price: product.compare_price,
    stock_quantity: product.stock_quantity,
    weight: product.weight,
    category_id: product.category_id,
    is_active: product.is_active,
    is_featured: product.is_featured,
    image_urls: imageUrls,
    images: imageUrls.length > 0 ? [] : (product.images || []).slice(0, 2),
    promotion: product.promotion ?? null,
    short_description: plainExcerpt(product.short_description),
    description: plainExcerpt(product.description),
    created_at: product.created_at,
    updated_at: product.updated_at,
  };
  return slim as Product;
}

export function toCardProducts(products: Product[] | null | undefined): Product[] {
  return (products || []).map(toCardProduct);
}
