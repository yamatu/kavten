'use client';

import StoreProductCard from '@/components/store/StoreProductCard';
import ViewModeSwitch from '@/components/store/ViewModeSwitch';
import CatalogFiltersSidebar, {
  countActiveCatalogFilters,
  type CatalogFilterValues,
} from '@/components/store/CatalogFiltersSidebar';
import { useState, useEffect, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { ProductService, type ProductFacets } from '@/services/product.service';
import { queryKeys } from '@/lib/react-query';
import Pagination from '@/components/common/Pagination';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import { formatCurrency, getDefaultProductImageWithSku, getProductImageUrl, hasProductPrice, productPathSegment } from '@/lib/utils';
import { useCartStore } from '@/store/cart.store';
import {
  AdjustmentsHorizontalIcon,
  FunnelIcon,
  ShoppingCartIcon,
  EyeIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { localizeProductContent } from '@/lib/i18n/content';
import type { Category, PaginationResponse, Product } from '@/types';
import { categoryFiltersFromParams, sameCategoryFilters, type CategoryProductFilters } from '@/lib/category-listing';
import { useScrollTopOnPageChange } from '@/hooks/useScrollTopOnPageChange';

interface CategoryProductsClientProps {
  category: Category;
  initialSearchParams: { [key: string]: string | string[] | undefined };
  initialPage?: PaginationResponse<Product>;
  initialFacets: ProductFacets;
  seoContent?: ReactNode;
}

export default function CategoryProductsClient({
  category,
  initialSearchParams,
  initialPage,
  initialFacets,
  seoContent,
}: CategoryProductsClientProps) {
  const router = useRouter();
  const { locale, t, href } = usePublicI18n();
  const searchParams = useSearchParams();
  const { addItem } = useCartStore();

  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [serverFilters] = useState(() => categoryFiltersFromParams(category.id, initialSearchParams));
  const [filters, setFilters] = useState<CategoryProductFilters>(serverFilters);

  useEffect(() => {
    setFilters(categoryFiltersFromParams(category.id, searchParams));
  }, [searchParams, category.id]);

  // The server renders the first page so crawlers see the products; later
  // filter changes fetch on the client.
  const { data: productsResponse, isLoading, error } = useQuery({
    queryKey: queryKeys.products.list(filters),
    queryFn: () => ProductService.getProducts(filters),
    initialData: initialPage && sameCategoryFilters(filters, serverFilters) ? initialPage : undefined,
    staleTime: 5 * 60 * 1000,
  });

  const products = (productsResponse?.data || []).map((product) => localizeProductContent(product, locale));
  const pagination = productsResponse ? {
    page: productsResponse.page,
    page_size: productsResponse.page_size,
    total: productsResponse.total,
    total_pages: productsResponse.total_pages
  } : null;

  const sidebarValues: CatalogFilterValues = {
    brand: filters.brand,
    min_price: filters.min_price,
    max_price: filters.max_price,
    on_sale: filters.on_sale,
    in_stock: filters.in_stock,
    is_featured: filters.is_featured,
    engine_type: filters.engine_type,
    power_source: filters.power_source,
    cylinders: filters.cylinders,
  };
  const activeFilterCount = countActiveCatalogFilters(sidebarValues);

  // Back to the top after a page change; filter/sort changes stay in place.
  const { page: currentFilterPage, ...filtersWithoutPage } = filters;
  useScrollTopOnPageChange(currentFilterPage, JSON.stringify(filtersWithoutPage));

  // Update URL when filters change
  const updateURL = (newFilters: typeof filters) => {
    const params = new URLSearchParams();

    Object.entries(newFilters).forEach(([key, value]) => {
      if (value && value !== '' && key !== 'category_id' && key !== 'is_active' && key !== 'include_descendants') {
        if (key === 'page' && value === 1) return;
        params.set(key, value.toString());
      }
    });

    const base = href(`/categories/${category.path || category.slug}`);
    const newURL = `${base}${params.toString() ? `?${params.toString()}` : ''}`;
    router.push(newURL, { scroll: false });
  };

  const handleFilterChange = (newFilters: Partial<typeof filters>) => {
    const updatedFilters = {
      ...filters,
      ...newFilters,
      page: 1
    };
    setFilters(updatedFilters);
    updateURL(updatedFilters);
  };

  const handlePageChange = (page: number) => {
    const updatedFilters = { ...filters, page };
    setFilters(updatedFilters);
    updateURL(updatedFilters);
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    let sort_by: CategoryProductFilters['sort_by'] = 'created_at';
    let sort_dir: CategoryProductFilters['sort_dir'] = 'desc';
    switch (val) {
      case 'name': sort_by = 'name'; sort_dir = 'asc'; break;
      case 'name_desc': sort_by = 'name'; sort_dir = 'desc'; break;
      case 'price_asc': sort_by = 'price'; sort_dir = 'asc'; break;
      case 'price_desc': sort_by = 'price'; sort_dir = 'desc'; break;
      case 'created_at': sort_by = 'created_at'; sort_dir = 'desc'; break;
    }
    handleFilterChange({ sort_by, sort_dir });
  };

  const sortValue = (() => {
    if (filters.sort_by === 'name' && filters.sort_dir === 'asc') return 'name';
    if (filters.sort_by === 'name' && filters.sort_dir === 'desc') return 'name_desc';
    if (filters.sort_by === 'price' && filters.sort_dir === 'asc') return 'price_asc';
    if (filters.sort_by === 'price' && filters.sort_dir === 'desc') return 'price_desc';
    return 'created_at';
  })();

  const clearFilters = () => {
    const clearedFilters: CategoryProductFilters = {
      page: 1,
      page_size: 48,
      category_id: String(category.id),
      include_descendants: 'true',
      sort_by: 'created_at',
      sort_dir: 'desc',
      min_price: '',
      max_price: '',
      brand: '',
      on_sale: '',
      in_stock: '',
      is_featured: '',
      engine_type: '',
      power_source: '',
      cylinders: '',
      search: '',
      is_active: 'true'
    };
    setFilters(clearedFilters);
    setShowFilters(false);
    const base = href(`/categories/${category.path || category.slug}`);
    router.push(base, { scroll: false });
  };

  const handleAddToCart = (product: Product) => {
    if (!hasProductPrice(product)) return;
    addItem(product, 1);
  };

  const hasActiveFilters = activeFilterCount > 0 || !!filters.search;

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-red-600 mb-4">
          <FunnelIcon className="h-12 w-12 mx-auto" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">{t('common.loadError')}</h3>
        <p className="text-gray-600">{t('common.tryAgain')}</p>
      </div>
    );
  }

  return (
    <div className="mt-3 grid grid-cols-1 gap-6 sm:mt-5 lg:mt-6 lg:grid-cols-[256px_minmax(0,1fr)] lg:items-start lg:gap-8">
      {/* Desktop Sticky Content Filters Sidebar */}
      <aside className="hidden min-w-0 lg:block lg:sticky lg:top-28">
        <CatalogFiltersSidebar
          facets={initialFacets}
          values={sidebarValues}
          onChange={(patch) => handleFilterChange(patch)}
          onClearAll={clearFilters}
          className="kv-filters-scroll max-h-[calc(100vh-8rem)] overflow-y-auto"
        />
      </aside>

      <section className="min-w-0">
      {/* Compact Single-Row Toolbar */}
      <div className="site-toolbar mb-3.5 px-3 py-2 sm:mb-5 sm:px-4 sm:py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* Left: Sort, mobile-only Filters trigger & inline count */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-none sm:gap-2.5">
            <select
              value={sortValue}
              onChange={handleSortChange}
              className="site-select min-w-0 flex-1 px-2.5 py-1.5 text-xs font-semibold sm:w-auto sm:flex-none sm:px-3 sm:text-sm"
            >
              <option value="name">{t('products.sortNameAsc')}</option>
              <option value="name_desc">{t('products.sortNameDesc')}</option>
              <option value="price_asc">{t('products.sortPriceAsc')}</option>
              <option value="price_desc">{t('products.sortPriceDesc')}</option>
              <option value="created_at">{t('products.sortNewest')}</option>
            </select>

            <div className="shrink-0 lg:hidden">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                className="site-secondary-action px-3 py-1.5 text-xs sm:px-3.5 sm:text-sm"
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

            <span className="hidden text-xs font-medium text-slate-500 lg:inline">
              {pagination ? (
                <>Showing {((pagination.page - 1) * pagination.page_size) + 1}-{Math.min(pagination.page * pagination.page_size, pagination.total)} of {pagination.total}</>
              ) : (
                <>{t('common.loading')}</>
              )}
              {hasActiveFilters && <> (filtered)</>}
            </span>
          </div>

          {/* Right: Clear, Page info & prominent Grid/List toggle */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="site-link-accent text-xs sm:text-sm"
              >
                Clear all
              </button>
            )}
            {pagination && (
              <span className="hidden text-xs font-semibold text-slate-500 md:inline">
                Page {pagination.page} of {pagination.total_pages}
              </span>
            )}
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
            {pagination ? (
              <>Showing {((pagination.page - 1) * pagination.page_size) + 1}-{Math.min(pagination.page * pagination.page_size, pagination.total)} of {pagination.total} products</>
            ) : (
              <>{t('common.loading')}</>
            )}
          </span>
          {pagination && (
            <span className="shrink-0 md:hidden">
              Page {pagination.page}/{pagination.total_pages}
            </span>
          )}
        </div>
      </div>

      {/* Mobile Filters Panel */}
      {showFilters && (
        <div className="mb-4 lg:hidden">
          <CatalogFiltersSidebar
            facets={initialFacets}
            values={sidebarValues}
            onChange={(patch) => handleFilterChange(patch)}
            onClearAll={clearFilters}
            onClose={() => setShowFilters(false)}
          />
        </div>
      )}

      {/* Products */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : products.length > 0 ? (
        <>
          {viewMode === 'grid' ? (
            <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 lg:gap-5">
              {products.map((product, index) => (
                <StoreProductCard key={product.id} product={product} priority={index < 4} />
              ))}
            </div>
          ) : (
            <div className="space-y-4 mb-8">
              {products.map((product) => (
                <div key={product.id} className="site-product-card p-4 sm:p-6">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <Link href={href(`/products/${productPathSegment(product)}`)} className="flex-shrink-0">
                      <Image
                        src={getProductImageUrl(
                          (product.image_urls && product.image_urls.length > 0) ? product.image_urls : (product.images || []),
                          getDefaultProductImageWithSku(product.sku)
                        )}
                        alt={`${product.name} - ${product.sku}`}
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
                      {(product.short_description || product.description) && (
                        <p className="text-sm text-slate-600 line-clamp-2">
                          {product.short_description || product.description}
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
                          title={t('common.viewDetails')}
                        >
                          <EyeIcon className="h-5 w-5" />
                        </Link>
                        {hasProductPrice(product) && (
                          <button
                            onClick={() => handleAddToCart(product)}
                            className="site-primary-action px-4 py-2 text-sm"
                            title={t('common.addToCart')}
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

          {/* Pagination */}
          {pagination && pagination.total_pages > 1 && (
            <div className="site-toolbar px-3.5 py-2.5 sm:px-5 sm:py-3">
              <Pagination
                currentPage={pagination.page}
                totalPages={pagination.total_pages}
                onPageChange={handlePageChange}
                showJump
              />
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12">
          <div className="text-slate-400 mb-4">
            <MagnifyingGlassIcon className="mx-auto h-12 w-12" />
          </div>
          <h3 className="text-lg font-semibold text-slate-950 mb-2">{t('products.noResults')}</h3>
          <p className="text-slate-600 mb-4">
            Try adjusting your filters or search terms.
          </p>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="site-primary-action px-4 py-2 text-sm"
            >
              Clear all filters
            </button>
          )}
        </div>
      )}
      {seoContent}
      </section>
    </div>
  );
}
