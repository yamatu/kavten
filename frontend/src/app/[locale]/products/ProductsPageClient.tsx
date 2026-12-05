'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import {
  AdjustmentsHorizontalIcon,
  MagnifyingGlassIcon,
  ShoppingCartIcon,
  EyeIcon
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import StoreProductCard from '@/components/store/StoreProductCard';
import ViewModeSwitch from '@/components/store/ViewModeSwitch';
import CatalogFiltersSidebar, {
  countActiveCatalogFilters,
  type CatalogFilterValues,
} from '@/components/store/CatalogFiltersSidebar';
import { STORE_CATEGORIES, categoryHref, categoryLabelKey } from '@/lib/store-catalog';
import CategoryIcon from '@/components/store/CategoryIcon';
import SmartPagination from '@/components/ui/SmartPagination';
import type { ProductFacets } from '@/services/product.service';
import { formatCurrency, getDefaultProductImageWithSku, getProductImageUrl, hasProductPrice, productPathSegment } from '@/lib/utils';
import { useCartStore } from '@/store/cart.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { buildProductListingPath, normalizeProductPageSize, PRODUCT_PAGE_SIZES } from '@/lib/product-listing';
import { useScrollTopOnPageChange } from '@/hooks/useScrollTopOnPageChange';
import type { Category, Product } from '@/types';

// Sorting is done by the API so it covers the whole catalogue, not only the
// products on the current page. Keys match the <select> option values.
const SORT_OPTIONS: Record<string, { sort_by?: string; sort_dir?: string }> = {
  featured: {},
  created_at: { sort_by: 'created_at', sort_dir: 'desc' },
  price_asc: { sort_by: 'price', sort_dir: 'asc' },
  price_desc: { sort_by: 'price', sort_dir: 'desc' },
  name: { sort_by: 'name', sort_dir: 'asc' },
  name_desc: { sort_by: 'name', sort_dir: 'desc' },
};

function sortKeyFromParams(params: { [key: string]: string | string[] | undefined }): string {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || '';
  const by = first(params.sort_by);
  const dir = first(params.sort_dir) === 'asc' ? 'asc' : 'desc';
  const hit = Object.entries(SORT_OPTIONS).find(([, option]) => option.sort_by === by && option.sort_dir === dir);
  return hit ? hit[0] : 'featured';
}

interface ProductsPageClientProps {
  initialData: {
    products: Product[];
    totalPages: number;
    total: number;
    categories: Category[];
    facets: ProductFacets;
    currentPage: number;
    pageSize: number;
    selectedCategory: string;
    searchQuery: string;
    selectedBrand: string;
  };
  searchParams: { [key: string]: string | string[] | undefined };
}

function readParam(params: { [key: string]: string | string[] | undefined }, key: string): string {
  const raw = params[key];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' ? val.trim() : '';
}

export default function ProductsPageClient({ initialData, searchParams }: ProductsPageClientProps) {
  const router = useRouter();
  const { t, href } = usePublicI18n();

  const [searchQuery, setSearchQuery] = useState(initialData.searchQuery);
  const selectedCategory = initialData.selectedCategory;
  const sortBy = sortKeyFromParams(searchParams);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filterValues: CatalogFilterValues = {
    brand: readParam(searchParams, 'brand'),
    min_price: readParam(searchParams, 'min_price'),
    max_price: readParam(searchParams, 'max_price'),
    on_sale: readParam(searchParams, 'on_sale') === 'true' ? 'true' : '',
    in_stock: readParam(searchParams, 'in_stock') === 'true' ? 'true' : '',
    is_featured: readParam(searchParams, 'is_featured') === 'true' ? 'true' : '',
    engine_type: readParam(searchParams, 'engine_type'),
    power_source: readParam(searchParams, 'power_source'),
    cylinders: readParam(searchParams, 'cylinders'),
  };
  const activeFilterCount = countActiveCatalogFilters(filterValues);
  const hasAnyFilter = Boolean(searchQuery || selectedCategory || activeFilterCount > 0);

  const currentPage = initialData.currentPage;
  const pageSize = initialData.pageSize;
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Back to the top after a page change (links, prev/next, go-to).
  const listingContextKey = JSON.stringify(
    Object.entries(searchParams).filter(([k]) => k !== 'page').sort(([a], [b]) => a.localeCompare(b)),
  );
  useScrollTopOnPageChange(currentPage, listingContextKey);


  const { addItem } = useCartStore();

  useEffect(() => {
    setSearchQuery(initialData.searchQuery);
  }, [initialData.searchQuery]);

  // Already filtered, sorted and paginated by the API.
  const sortedProducts = initialData.products;

  // Use server-side pagination data
  const totalPages = initialData.totalPages;
  const totalProducts = initialData.total;

  const handleAddToCart = (product: Product) => {
    if (!hasProductPrice(product)) return;
    addItem(product, 1);
  };

  const clearAllFilters = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearchQuery('');
    setMobileFiltersOpen(false);
    router.push(href(buildProductListingPath({}, { page_size: pageSize })));
  };

  // Navigation cancels an older search so it cannot overwrite a new page size.
  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, [searchParams]);

  const handleFilterPatch = (patch: Partial<CatalogFilterValues>) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const updates: Record<string, string | number | undefined> = {
      page: 1,
      search: searchQuery.trim(),
    };
    for (const [k, v] of Object.entries(patch)) {
      updates[k] = v ? v : undefined;
    }
    router.push(href(buildProductListingPath(searchParams, updates)), { scroll: false });
  };

  const handleSortChange = (value: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const option = SORT_OPTIONS[value] || {};
    router.push(href(buildProductListingPath(searchParams, {
      sort_by: option.sort_by, sort_dir: option.sort_dir, page: 1, search: searchQuery.trim(),
    })), { scroll: false });
  };

  // Handle pagination with URL update
  const getPageHref = (page: number) => href(buildProductListingPath(searchParams, { page }));
  const handlePageChange = (page: number) => router.push(getPageHref(page), { scroll: false });
  const handlePageSizeChange = (value: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    router.push(href(buildProductListingPath(searchParams, {
      page_size: normalizeProductPageSize(value), page: 1, search: searchQuery.trim(),
    })), { scroll: false });
  };



  return (
    <Layout>
      <div className="site-page-shell min-h-screen">
        <div className="kv-container pb-6 pt-3 sm:pb-10 sm:pt-5 lg:pt-6">
          <header className="kv-catalog-header kv-dots px-3.5 py-2.5 sm:px-6 sm:py-5 lg:px-7 lg:py-6">
            <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8">
              <div className="min-w-0">
                <span className="kv-kicker hidden sm:inline-flex">{t('nav.products')}</span>
                <div className="flex items-center justify-between gap-2 sm:mt-2 sm:block">
                  <h1 className="kv-display min-w-0 text-xl font-extrabold leading-tight text-[var(--site-ink)] sm:text-3xl lg:text-[2.35rem]">
                    {initialData.searchQuery ? `“${initialData.searchQuery}”` : t('store.list.title')}
                  </h1>
                  <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--site-ink)]/20 bg-white/85 px-2 py-0.5 text-[11px] font-extrabold text-[var(--site-ink)] sm:hidden">
                    {totalProducts.toLocaleString('en-US')}
                  </span>
                </div>
                <p className="mt-1 hidden max-w-2xl text-[15px] leading-6 text-[var(--site-muted)] sm:mt-2 sm:block">
                  {t('store.list.text')}
                </p>
              </div>

              <div className="hidden shrink-0 items-center gap-2.5 lg:flex" aria-hidden>
                <div className="rounded-2xl border-2 border-[var(--site-ink)]/80 bg-white px-4 py-2.5 text-center shadow-[3px_3px_0_rgba(31,27,24,0.12)]">
                  <div className="kv-display text-2xl font-extrabold leading-none text-[var(--site-primary)]">
                    {totalProducts.toLocaleString('en-US')}
                  </div>
                  <div className="mt-1 text-[11px] font-bold uppercase tracking-wide text-[var(--site-muted)]">
                    {t('nav.products')}
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-[var(--site-ink)]/80 bg-[var(--site-yellow)] px-4 py-2.5 text-center shadow-[3px_3px_0_rgba(31,27,24,0.12)]">
                  <div className="kv-display text-2xl font-extrabold leading-none text-[var(--site-ink)]">
                    {STORE_CATEGORIES.length}
                  </div>
                  <div className="mt-1 text-[11px] font-bold uppercase tracking-wide text-[var(--site-ink)]/80">
                    {t('nav.categories')}
                  </div>
                </div>
              </div>
            </div>

            <div className="kv-scrollbar-none -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:mt-4 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:border-t sm:border-dashed sm:border-[var(--site-ink)]/15 sm:pt-3.5">
              <Link href={href('/products')} className={`kv-chip ${!initialData.searchQuery && !selectedCategory ? 'kv-chip-active' : ''}`}>
                {t('store.allProducts')} <span className="opacity-70">{!initialData.searchQuery && !selectedCategory ? totalProducts : ''}</span>
              </Link>
              {STORE_CATEGORIES.map((category) => (
                <Link key={category.slug} href={href(categoryHref(category.slug))} className="kv-chip">
                  <CategoryIcon slug={category.slug} className="h-3.5 w-3.5 text-[var(--site-primary)] sm:h-4 sm:w-4" /> {t(categoryLabelKey(category.slug))}
                </Link>
              ))}
            </div>
          </header>

          <div className="mt-3 flex flex-col gap-6 sm:mt-5 lg:mt-6 lg:flex-row lg:items-start lg:gap-8">
            {/* Desktop Sticky Content Filters Sidebar */}
            <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-28">
              <CatalogFiltersSidebar
                facets={initialData.facets}
                values={filterValues}
                onChange={handleFilterPatch}
                onClearAll={clearAllFilters}
                className="kv-filters-scroll max-h-[calc(100vh-8rem)] overflow-y-auto"
              />
            </aside>

            {/* Main Content */}
            <div className="min-w-0 flex-1">
              {/* Compact Single-Row Toolbar */}
              <div className="site-toolbar mb-3.5 px-3 py-2 sm:mb-5 sm:px-4 sm:py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                  {/* Left: Sort, mobile-only Filters trigger, page size & compact count */}
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-none sm:gap-2.5">
                    <select
                      value={sortBy}
                      onChange={(e) => handleSortChange(e.target.value)}
                      aria-label={t('products.sortFeatured')}
                      className="site-select min-w-0 flex-1 px-2.5 py-1.5 text-xs font-semibold sm:w-auto sm:flex-none sm:px-3 sm:text-sm"
                    >
                      <option value="featured">{t('products.sortFeatured')}</option>
                      <option value="name">{t('products.sortNameAsc')}</option>
                      <option value="name_desc">{t('products.sortNameDesc')}</option>
                      <option value="price_asc">{t('products.sortPriceAsc')}</option>
                      <option value="price_desc">{t('products.sortPriceDesc')}</option>
                      <option value="created_at">{t('products.sortNewest')}</option>
                    </select>
                    <div className="shrink-0 lg:hidden">
                      <button
                        type="button"
                        onClick={() => setMobileFiltersOpen((open) => !open)}
                        className="site-secondary-action px-3 py-1.5 text-xs sm:text-sm"
                      >
                        <AdjustmentsHorizontalIcon className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Filters
                        {activeFilterCount > 0 ? (
                          <span className="ml-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[var(--site-primary)] px-1 text-[10px] font-extrabold text-white">
                            {activeFilterCount}
                          </span>
                        ) : null}
                      </button>
                    </div>
                    <label className="hidden shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-600 sm:flex sm:text-sm">
                      <span>{t('products.show')}</span>
                      <select
                        value={pageSize}
                        onChange={(event) => handlePageSizeChange(event.target.value)}
                        aria-label={t('products.perPage')}
                        className="site-select w-[4.25rem] px-2.5 py-1.5 text-sm font-semibold"
                      >
                        {PRODUCT_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                      </select>
                    </label>
                    <span className="hidden text-xs font-medium text-slate-500 lg:inline">
                      {t('products.showing', { shown: sortedProducts.length, total: totalProducts })}
                      {hasAnyFilter ? ` (${t('products.filtered')})` : ''}
                      {searchQuery ? ` · ${t('products.forQuery', { query: searchQuery })}` : ''}
                    </span>
                  </div>

                  {/* Right: Clear, page count & prominent Grid/List toggle */}
                  <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                    {hasAnyFilter && (
                      <button
                        onClick={clearAllFilters}
                        className="site-link-accent text-xs sm:text-sm"
                      >
                        {t('products.clearFilters')}
                      </button>
                    )}
                    <span className="hidden text-xs font-semibold text-slate-500 md:inline">
                      {t('products.pageOf', { page: currentPage, total: totalPages })}
                    </span>
                    <ViewModeSwitch
                      value={viewMode}
                      onChange={setViewMode}
                      gridLabel={t('products.gridView')}
                      listLabel={t('products.listView')}
                    />
                  </div>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 lg:hidden">
                  <span className="truncate">
                    {t('products.showing', { shown: sortedProducts.length, total: totalProducts })}
                    {hasAnyFilter ? ` (${t('products.filtered')})` : ''}
                  </span>
                  <span className="shrink-0 md:hidden">
                    {t('products.pageOf', { page: currentPage, total: totalPages })}
                  </span>
                </div>
              </div>

              {/* Mobile Filters Panel */}
              {mobileFiltersOpen ? (
                <div className="mb-4 lg:hidden">
                  <CatalogFiltersSidebar
                    facets={initialData.facets}
                    values={filterValues}
                    onChange={handleFilterPatch}
                    onClearAll={clearAllFilters}
                    onClose={() => setMobileFiltersOpen(false)}
                  />
                </div>
              ) : null}

              {/* Products Grid/List */}
              {viewMode === 'grid' ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 lg:gap-5">
                  {sortedProducts.map((product, index) => (
                    <StoreProductCard key={product.id} product={product} priority={index < 4} />
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {sortedProducts.map((product) => (
                    <div key={product.id} className="site-product-card p-4 sm:p-6">
                      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                        <Link href={href(`/products/${productPathSegment(product)}`)} className="flex-shrink-0">
                          <Image
                            src={getProductImageUrl(
                              (product.image_urls && product.image_urls.length > 0) ? product.image_urls : (product.images || []),
                              getDefaultProductImageWithSku(product.sku)
                            )}
                            alt={product.name}
                            width={120}
                            height={120}
                            sizes="120px"
                            className="h-28 w-full object-contain rounded-md border border-slate-200 bg-white p-2 sm:h-24 sm:w-24"
                            loading="lazy"
                          />
                        </Link>

                        <div className="flex-1 min-w-0">
                          <h3 className="text-lg font-semibold text-slate-950 mb-1">
                            <Link href={href(`/products/${productPathSegment(product)}`)} className="site-product-title">

                              {product.name}
                            </Link>
                          </h3>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">SKU: {product.sku}</p>
                          {product.description && (
                            <p className="text-sm text-slate-600 line-clamp-2">
                              {product.description}
                            </p>
                          )}
                        </div>

                        <div className="flex-shrink-0 text-left sm:text-right">
                          <div className="text-xl font-bold text-[var(--site-primary)] mb-2">
                            {hasProductPrice(product) ? formatCurrency(product.price) : (
                              <Link href={href(`/products/${productPathSegment(product)}`)} className="site-primary-action inline-flex max-w-full px-3 py-2 text-center text-sm font-semibold">
                                {t('products.contactForQuote')}
                              </Link>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={href(`/products/${productPathSegment(product)}`)}
                              className="site-secondary-action h-9 w-9"
                              title={`View ${product.name} details`}
                            >
                              <EyeIcon className="h-5 w-5" />
                            </Link>
                            {hasProductPrice(product) && (
                              <button
                                onClick={() => handleAddToCart(product)}
                                className="site-primary-action px-4 py-2 text-sm"
                                title={`Add ${product.name} to cart`}
                              >
                                <ShoppingCartIcon className="h-4 w-4 mr-2" />
                                {t('common.addToCart')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Smart Pagination */}
              {totalPages > 1 && (
                <div className="mt-8">
                  <SmartPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                    getPageHref={getPageHref}
                  />
                </div>
              )}

              {/* No Products Found */}
              {sortedProducts.length === 0 && (
                <div className="text-center py-12">
                  <div className="text-slate-400 mb-4">
                    <MagnifyingGlassIcon className="mx-auto h-12 w-12" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-950 mb-2">{t('products.noResults')}</h3>
                  <p className="text-slate-500">{t('store.list.empty')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
