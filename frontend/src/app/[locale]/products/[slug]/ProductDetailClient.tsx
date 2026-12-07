'use client';

import { useState, useEffect, useRef, useCallback, useMemo, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import {
  ShoppingCartIcon,
  CheckIcon,
  TruckIcon,
  ShieldCheckIcon,
  ArrowLeftIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  ChevronDownIcon,
  NoSymbolIcon,
  BellAlertIcon,
  TagIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import ProductImageViewer from '@/components/product/ProductImageViewer';
import ProductReviews, { RatingStars, summarizeReviews } from '@/components/product/ProductReviews';
import ProductDiscussions from '@/components/product/ProductDiscussions';
import ProductManualsSection from '@/components/product/ProductManualsSection';
import ProductSEO from '@/components/seo/ProductSEO';
import ProductConfigurator, { defaultVariant } from '@/components/product/ProductConfigurator';
import ProductPurchaseActions from '@/components/product/ProductPurchaseActions';
import type { PaymentMethodPublic } from '@/services/payment-method.service';
import ProductVideos, { PLAY_PRODUCT_VIDEO_EVENT, parseProductVideos } from '@/components/product/ProductVideos';
import { PlayCircleIcon } from '@heroicons/react/24/solid';
import { ProductService } from '@/services/product.service';
import { CategoryService } from '@/services/category.service';
import { ShippingRateService } from '@/services/shipping-rate.service';
import type { ShippingRatePublic, ShippingQuote } from '@/services/shipping-rate.service';
import type { PaginationResponse, Product, ProductImage, Category, CommercePolicySetting } from '@/types';
import {
  FALLBACK_COMMERCE_POLICY,
  resolveWarrantyPeriod,
  isCommercePolicyConfirmed,
} from '@/lib/commerce-policy';
import { getProductFacts, productBoxContents, productLeadSentence, splitBoxItem } from '@/lib/product-facts';
import { brandToSlug, getRelatedGuidesForContext } from '@/lib/brands';
import ProductDescriptionBody from '@/components/product/ProductDescriptionBody';
import { queryKeys } from '@/lib/react-query';
import { formatCurrency, getDefaultProductImageWithSku, getProductImageUrl, hasProductPrice, productPathSegment } from '@/lib/utils';
import { useCartStore } from '@/store/cart.store';
import { useRouter } from 'next/navigation';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import PromoCountdown from '@/components/store/promo/PromoCountdown';
import { hasTranslationForLocale, localizeCategoryContent, localizeProductContent } from '@/lib/i18n/content';
import { buildSemanticProductName, inferProductTypeLabel } from '@/lib/product-seo';
import { stripDuplicateGeneratedSections } from '@/lib/product-description';
import {
  buildProductFaqs,
  customCompatibilityInfo,
  customInstallationGuide,
  customMaintenanceTips,
  extraSpecRows,
} from '@/lib/product-content';

interface ProductDetailClientProps {
  productSku: string;
  /** Server date (YYYY-MM-DD) anchoring BackOrder offer validFrom. */
  referenceDate?: string;
  initialProduct?: Product;
  contentLocale?: string;
  /** Admin-editable shipping / warranty / returns promise (server supplied). */
  commercePolicy?: CommercePolicySetting;
  // Server-rendered context; when absent the client fetches it after hydration.
  initialCategory?: Category;
  initialCategoryBreadcrumb?: Category[];
  initialRelatedProducts?: PaginationResponse<Product>;
  // null = the server looked the category up and it has no nested path.
  initialCategoryPath?: string | null;
  /** Admin-configured public payment methods (server supplied). */
  initialPaymentMethods?: PaymentMethodPublic[];
  /** Admin-configured WhatsApp link from social media settings (server supplied). */
  initialWhatsAppUrl?: string;
}

function parseTechnicalSpecs(raw?: string): Record<string, string> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
      return parsed as Record<string, string>;
    }
  } catch { /* ignore */ }
  return null;
}

function stripHtml(text?: string): string {
  return String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeComparisonText(text?: string): string {
  return stripHtml(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function FAQAccordionItem({
  index,
  question,
  answer,
  open,
  onToggle,
}: {
  index: number;
  question: string;
  answer: string;
  open: boolean;
  onToggle: () => void;
}) {
  const answerId = useId();
  const num = String(index + 1).padStart(2, '0');
  return (
    <div
      className={`transition-colors duration-200 ${
        open ? 'bg-[#fffcf6]' : 'bg-white'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={answerId}
        className="pdp-faq-q flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-6 sm:py-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tracking-tight transition-colors duration-200 ${
              open
                ? 'bg-[var(--site-primary)] text-white'
                : 'border border-[#e5d9c5] bg-[var(--site-cream)] text-[#6d5a47]'
            }`}
          >
            {num}
          </span>
          <span className="pdp-faq-title text-sm font-bold leading-snug text-slate-950 transition-colors duration-200 sm:text-[15px]">
            {question}
          </span>
        </div>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
            open
              ? 'border-[var(--site-primary)]/30 bg-[var(--site-primary)]/10 text-[var(--site-primary)]'
              : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          <ChevronDownIcon
            className={`h-4 w-4 transition-transform duration-300 ease-out ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>
      {/*
        The answer stays mounted in the DOM when collapsed so crawlers and AI
        answer engines can index it, while CSS Grid rows provide buttery-smooth
        GPU-friendly expand/collapse animation with zero layout snap.
      */}
      <div
        id={answerId}
        aria-hidden={!open}
        inert={!open || undefined}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 pb-4 pt-0.5 sm:px-6 sm:pb-5">
            <div className="border-l-2 border-[var(--site-primary)]/35 pl-3.5 text-sm leading-relaxed text-slate-700 sm:ml-10">
              {answer}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductFAQSection({
  title,
  faqs,
}: {
  title: string;
  faqs: Array<{ id?: number | string; question: string; answer: string }>;
}) {
  const [openSet, setOpenSet] = useState<Set<number>>(() => new Set([0]));
  const allOpen = faqs.length > 0 && openSet.size >= faqs.length;

  const toggleIndex = (idx: number) => {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleAll = () => {
    if (allOpen) setOpenSet(new Set());
    else setOpenSet(new Set(faqs.map((_, i) => i)));
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">{title}</h2>
          <span className="rounded-full border border-[#e3d7c3] bg-[var(--site-cream)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--site-ink)]">
            {faqs.length}
          </span>
        </div>
        {faqs.length > 1 && (
          <button
            type="button"
            onClick={toggleAll}
            className="rounded-full border border-[#dfd3c0] bg-white px-3 py-1 text-xs font-bold text-slate-700 transition hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]"
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </div>
      <div className="site-detail-panel overflow-hidden divide-y divide-[#efe5d5]">
        {faqs.map((faq, idx) => (
          <FAQAccordionItem
            key={faq.id || faq.question}
            index={idx}
            question={faq.question}
            answer={faq.answer}
            open={openSet.has(idx)}
            onToggle={() => toggleIndex(idx)}
          />
        ))}
      </div>
    </section>
  );
}

export default function ProductDetailClient({
  productSku,
  initialProduct,
  contentLocale,
  commercePolicy,
  referenceDate,
  initialCategory,
  initialCategoryBreadcrumb,
  initialRelatedProducts,
  initialCategoryPath,
  initialPaymentMethods,
  initialWhatsAppUrl,
}: ProductDetailClientProps) {
  const { locale, t, href: localizedHref } = usePublicI18n();
  // Every commercial promise shown on the page comes from the admin-editable
  // commerce policy, so nothing here has to be edited in code.
  const policy = commercePolicy ? { ...FALLBACK_COMMERCE_POLICY, ...commercePolicy } : FALLBACK_COMMERCE_POLICY;
  const shownWarranty = resolveWarrantyPeriod(initialProduct?.warranty_period, policy);
  // Seeded policy defaults are never shown as promises; see isCommercePolicyConfirmed.
  const policyConfirmed = isCommercePolicyConfirmed(commercePolicy);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity] = useState(1);
  // Phones: once the main buy buttons scroll away, show a compact sticky bar.
  const actionsRef = useRef<HTMLDivElement>(null);
  const [showStickyBuy, setShowStickyBuy] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);

  const [shippingCountry, setShippingCountry] = useState('');
  const [shippingQuote, setShippingQuote] = useState<ShippingQuote | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState('');
  const [countrySearch, setCountrySearch] = useState('');
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const countryInputRef = useRef<HTMLInputElement>(null);
  const countryDropdownRef = useRef<HTMLDivElement>(null);

  const { addItem } = useCartStore();
  const router = useRouter();

  // Fetch product details by SKU
  const { data: product, isLoading, error } = useQuery({
    queryKey: queryKeys.products.detailBySku(productSku),
    queryFn: () => ProductService.getProductBySku(productSku),
    enabled: !!productSku && !initialProduct,
    initialData: initialProduct,
    staleTime: 120000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retry: false,
  });
  useEffect(() => {
    const node = actionsRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      setShowStickyBuy(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [product?.id, isLoading]);

  // Keep the floating WhatsApp button clear of the mobile/tablet sticky buy bar.
  const stickyBuyVisible = Boolean(product && hasProductPrice(product) && showStickyBuy);
  useEffect(() => {
    const root = document.documentElement;
    if (stickyBuyVisible) {
      root.style.setProperty("--kv-floating-bottom-offset", "4.5rem");
    } else {
      root.style.removeProperty("--kv-floating-bottom-offset");
    }
    return () => {
      root.style.removeProperty("--kv-floating-bottom-offset");
    };
  }, [stickyBuyVisible]);

  // Category + breadcrumb normally come from the server; the trail endpoint is
  // a small fallback (never the full category tree or the category's products).
  const { data: fetchedTrail } = useQuery({
    queryKey: ['categoryTrail', product?.category_id],
    queryFn: () => CategoryService.getCategoryTrail(product!.category_id),
    enabled: !!product?.category_id && !initialCategory,
    staleTime: 300000,
  });
  const fetchedCategory = initialCategory ?? fetchedTrail?.category;
  const fetchedCategoryBreadcrumb = initialCategoryBreadcrumb ?? fetchedTrail?.breadcrumb;
  const categoryPath = initialCategoryPath !== undefined ? initialCategoryPath : fetchedTrail?.category.path;
  const category = useMemo(
    () => fetchedCategory ? localizeCategoryContent(fetchedCategory, locale) : product?.category,
    [fetchedCategory, locale, product?.category],
  );
  const categoryBreadcrumb = useMemo(
    () => fetchedCategoryBreadcrumb?.map((item) => localizeCategoryContent(item, locale)),
    [fetchedCategoryBreadcrumb, locale],
  );

  // Fetch related products
  const { data: fetchedRelatedProducts } = useQuery<PaginationResponse<Product>>({
    queryKey: queryKeys.products.list({ category: product?.category_id }),
    queryFn: () => ProductService.getProducts({
      category_id: product?.category_id ? String(product.category_id) : undefined,
      page_size: 4
    }),
    enabled: !!product?.category_id && !initialRelatedProducts,
    initialData: initialRelatedProducts,
  });
  const relatedProducts = useMemo<PaginationResponse<Product>>(
    () => fetchedRelatedProducts
      ? {
          ...fetchedRelatedProducts,
          data: (fetchedRelatedProducts.data || [])
            .map((item) => hasTranslationForLocale(item.translations, locale)
              ? localizeProductContent(item, locale)
              : item),
        }
      : { data: [], page: 1, page_size: 4, total: 0, total_pages: 1 },
    [fetchedRelatedProducts, locale],
  );

  const resolveCategoryHref = () => {
    if (!product?.category_id) return null;
    if (categoryPath) return `/categories/${categoryPath}`;
    if (product?.category?.slug) return `/categories/${product.category.slug}`;
    return null;
  };

  // Shipping countries are identical for every product: load them once the
  // browser is idle (off the hydration/LCP path) and reuse them across product
  // views. On failure the calculator just stays hidden.
  const [shippingDataEnabled, setShippingDataEnabled] = useState(false);
  useEffect(() => {
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (idleWindow.requestIdleCallback) {
      const handle = idleWindow.requestIdleCallback(() => setShippingDataEnabled(true), { timeout: 2000 });
      return () => idleWindow.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(() => setShippingDataEnabled(true), 800);
    return () => window.clearTimeout(timer);
  }, []);
  const { data: shippingData } = useQuery({
    queryKey: ['shipping-rates', 'public-countries'],
    queryFn: async () => {
      const [countries, freeCountries] = await Promise.all([
        ShippingRateService.publicCountries(),
        ShippingRateService.publicFreeShippingCountries(),
      ]);
      return { countries, freeCodes: freeCountries.map((c) => c.country_code) };
    },
    enabled: shippingDataEnabled,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const shippingCountries = useMemo<ShippingRatePublic[]>(() => shippingData?.countries ?? [], [shippingData]);
  const freeShippingCodes = useMemo(() => new Set(shippingData?.freeCodes ?? []), [shippingData]);

  // Auto-calculate shipping when country changes
  useEffect(() => {
    if (!shippingCountry || !product) return;
    if (freeShippingCodes.has(shippingCountry)) {
      setShippingQuote(null);
      setShippingError('');
      return;
    }
    let cancelled = false;
    setShippingLoading(true);
    setShippingError('');
    (async () => {
      try {
        const weight = product.weight || 0.5;
        const quote = await ShippingRateService.quote(shippingCountry, weight);
        if (!cancelled) setShippingQuote(quote);
      } catch {
        if (!cancelled) setShippingError('Unable to calculate shipping for this destination');
      } finally {
        if (!cancelled) setShippingLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [shippingCountry, product, freeShippingCodes]);

  // Fuzzy-filtered countries for searchable dropdown
  const filteredCountries = useMemo(() => {
    if (!countrySearch.trim()) return shippingCountries;
    const q = countrySearch.toLowerCase();
    return shippingCountries.filter(c =>
      c.country_name.toLowerCase().includes(q) ||
      c.country_code.toLowerCase().includes(q)
    );
  }, [shippingCountries, countrySearch]);

  // Close country dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        countryDropdownRef.current &&
        !countryDropdownRef.current.contains(e.target as Node)
      ) {
        setCountryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectCountry = useCallback((code: string, name: string) => {
    setShippingCountry(code);
    setCountrySearch(name);
    setCountryDropdownOpen(false);
  }, []);

  const cartVariantFor = (p: Product) => {
    const v = (p.variants || []).find((x) => x.id === selectedVariantId) || defaultVariant(p.variants);
    return v ? { id: v.id, name: v.name, price: Number(v.price) } : null;
  };

  const handleWhatsAppInquiry = (askRestock = false, configuredUrl?: string) => {
    if (!product) return;
    const chosen = cartVariantFor(product);
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const text = [
      askRestock ? `Hi, this product is sold out on your site. When will it be available again?` : `Hi, I'd like to inquire about this product:`,
      ``,
      `Product: ${computedHeading}`,
      `SKU: ${product.sku}`,
      ...(chosen ? [`Configuration: ${chosen.name}`] : []),
      hasProductPrice(product) ? `Price: ${formatCurrency(chosen?.price ?? product.price)}` : `Price: Please quote`,
      ``,
      `Link: ${url}`,
      ``,
      askRestock ? `Thank you!` : `Please send me a quote. Thank you!`,
    ].join('\n');

    const baseLink = String(configuredUrl || initialWhatsAppUrl || 'https://wa.me/8619306210855').trim();
    const isNumberLink = /wa\.me\/\d+/i.test(baseLink);
    const target = isNumberLink
      ? `${baseLink}${baseLink.includes('?') ? '&' : '?'}text=${encodeURIComponent(text)}`
      : baseLink;
    window.open(target, '_blank', 'noopener,noreferrer');
  };

  const isSoldOut = (p: Product) => {
    if (Number(p.stock_quantity) <= 0) return true;
    const v = (p.variants || []).find((x) => x.id === selectedVariantId) || defaultVariant(p.variants);
    return v?.stock_quantity != null && Number(v.stock_quantity) <= 0;
  };

  const expressNavLockRef = useRef(false);

  const handleExpressPayment = async (methodCode: string) => {
    if (expressNavLockRef.current) return;
    if (!product || !hasProductPrice(product) || isSoldOut(product)) return;
    expressNavLockRef.current = true;
    try {
      // Ensure persisted cart finished rehydrating before mutating so rehydrate cannot overwrite the new item
      if (typeof window !== 'undefined' && useCartStore.persist && !useCartStore.persist.hasHydrated()) {
        await useCartStore.persist.rehydrate();
      }
      const ok = useCartStore.getState().addItem(product, quantity, cartVariantFor(product));
      if (!ok || useCartStore.getState().items.length === 0) {
        return;
      }
      const query = methodCode ? `?method=${encodeURIComponent(methodCode)}` : '';
      router.push(localizedHref(`/checkout/guest${query}`));
    } finally {
      window.setTimeout(() => {
        expressNavLockRef.current = false;
      }, 600);
    }
  };

  const handleAddToCart = () => {
    if (product && hasProductPrice(product) && !isSoldOut(product)) {
      addItem(product, quantity, cartVariantFor(product));
    }
  };

  const handleImageIndexChange = (index: number) => {
    setSelectedImageIndex(index);
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div>
        </div>
      </Layout>
    );
  }

  // Show Not Found when we have no product
  if (!product) {
    if (error || !isLoading) {
      return (
        <Layout>
          <div className="min-h-screen flex items-center justify-center">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-slate-950 mb-4">{t('product.notFound')}</h1>
              <p className="text-slate-600 mb-8">{t('product.notFoundDescription')}</p>
              <Link
                href={localizedHref('/products')}
                className="site-primary-action px-4 py-2 text-sm"
              >
                <ArrowLeftIcon className="h-4 w-4 mr-2" />
                {t('product.back')}
              </Link>
            </div>
          </div>
        </Layout>
      );
    }
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div>
        </div>
      </Layout>
    );
  }

  // Below is identical rendering from original client component
  // ... to keep patch minimal, we re-use exactly the same JSX

  // Normalize image arrays
  const rawImages: string[] | ProductImage[] | string | ProductImage | null =
    product.image_urls && product.image_urls.length > 0
      ? product.image_urls
      : (product.images || []);

  const images: Array<string | ProductImage> = Array.isArray(rawImages)
    ? rawImages
    : (typeof rawImages === 'string'
        ? (() => {
            try {
              const parsed = JSON.parse(rawImages);
              if (Array.isArray(parsed)) return parsed as Array<string | ProductImage>;
            } catch {}
            return rawImages ? [rawImages] : [];
          })()
        : (rawImages && typeof rawImages === 'object'
            ? [rawImages]
            : []));

  const semanticProduct = category ? { ...product, category } : product;
  const categoryName = inferProductTypeLabel(semanticProduct);
  const brandName = (product.brand || '').trim();
  const normalizedName = String(product.name || '').trim();
  const skuOnlyName = normalizeComparisonText(normalizedName) === normalizeComparisonText(product.sku);
  const nameAlreadyHasBrand = brandName && normalizeComparisonText(normalizedName).includes(normalizeComparisonText(brandName));
  const headingParts = [
    !nameAlreadyHasBrand ? brandName : '',
    normalizedName || product.sku,
    skuOnlyName ? categoryName : '',
  ].filter(Boolean);
  const computedHeading = buildSemanticProductName(semanticProduct) || headingParts.join(' ').replace(/\s+/g, ' ').trim();
  const canPurchase = hasProductPrice(product);
  const activeVariants = (product.variants || []).filter((v) => v.is_active !== false && Number(v.price) > 0);
  const selectedVariant = activeVariants.find((v) => v.id === selectedVariantId) || defaultVariant(activeVariants);
  const displayPrice = selectedVariant ? Number(selectedVariant.price) : product.price;
  // Sold out: the product (or the chosen configuration) has no stock. Checkout
  // rejects these server-side, so the page must not offer to sell them.
  const soldOut = Number(product.stock_quantity) <= 0
    || (selectedVariant?.stock_quantity != null && Number(selectedVariant.stock_quantity) <= 0);
  const canBuy = canPurchase && !soldOut;
  const scrollToStockAlert = () => {
    const node = document.getElementById('back-in-stock');
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => node.querySelector('input')?.focus({ preventScroll: true }), 450);
  };
  const rawComparePrice = selectedVariant ? selectedVariant.compare_price : product.compare_price;
  const displayComparePrice = rawComparePrice && Number(rawComparePrice) > displayPrice ? Number(rawComparePrice) : null;
  const percentOff = displayComparePrice ? Math.round(((displayComparePrice - displayPrice) / displayComparePrice) * 100) : 0;
  const onSale = canPurchase && displayComparePrice !== null && percentOff >= 1;
  const saving = onSale ? (displayComparePrice ?? 0) - displayPrice : 0;
  const promotion = product.promotion;
  const productVideos = parseProductVideos(product.video_urls);
  // Keep this href identical during SSR and hydration. The SKU/model is enough
  // for the sales team to identify the quote request without leaking a runtime URL.
  const quoteEmailHref = `mailto:sales@kavten.com?subject=${encodeURIComponent(`Quote request: ${product.sku}`)}&body=${encodeURIComponent(`Hello, please provide price and lead time for ${computedHeading} (${product.sku}).`)}`;

  // Fallback copy only restates facts the record actually carries. The earlier
  // version published industrial-automation sentences ("for CNC systems", "EMI
  // protection") on a model-engine catalogue: wrong topic, identical wording on
  // every product of a category, and exactly the pattern thin-content filters
  // remove. Products without a description now stay short instead of invented.
  const getFallbackDescription = () => {
    const sku = product.sku || '';
    const stockText = product.stock_quantity && product.stock_quantity > 0 ? 'In stock.' : 'Currently sold out.';
    const factText = getProductFacts(product, product.category?.slug)
      .filter((fact) => ['engine', 'cylinders', 'power', 'build', 'parts', 'scale', 'age'].includes(fact.key))
      .slice(0, 4)
      .map((fact) => `${fact.label}: ${fact.value}.`);
    const headline = `${brandName ? `${brandName} ` : ''}${sku}${categoryName ? ` - ${categoryName}` : ''}.`;
    return [headline, ...factText, stockText].join(' ');
  };

  const specs = parseTechnicalSpecs(product.technical_specs);
  const reviewSummary = summarizeReviews(product.reviews);
  const rawDescription = product.description && product.description.trim().length > 0
    ? product.description
    : getFallbackDescription();
  // Legacy generated copy repeated facts that already have their own sections.
  // Strip those blocks here so an old product stops showing them twice; the
  // stored description is never modified.
  // Generated spec/compatibility blocks inside old descriptions are always
  // template copy: the details table covers the specs, the FAQ covers fitment.
  const descriptionToShow = stripDuplicateGeneratedSections(rawDescription, {
    hasSpecifications: true,
    hasCompatibility: true,
  });
  const categoryHref = resolveCategoryHref();
  const activeFaqs = buildProductFaqs(product, { categorySlug: product.category?.slug });
  const keyFacts = getProductFacts(product, product.category?.slug).filter((fact) => fact.key !== 'options').slice(0, 8);
  const boxContents = productBoxContents(product, 60);
  const BOX_CHIPS = 6;
  const leadSentence = productLeadSentence(product);
  const compatibilityText = customCompatibilityInfo(product);
  const installationText = customInstallationGuide(product);
  const maintenanceText = customMaintenanceTips(product);
  const extraSpecs = extraSpecRows(specs, product);
  const resourceLinks = [
    product.datasheet_url ? { href: product.datasheet_url, label: 'Datasheet' } : null,
    product.manual_url ? { href: product.manual_url, label: 'Manual' } : null,
  ].filter(Boolean) as Array<{ href: string; label: string }>;
  return (
    <Layout>
      {/* Enhanced SEO with structured data */}
      <ProductSEO
        product={product}
        category={category}
        categoryBreadcrumb={categoryBreadcrumb}
        contentLocale={contentLocale}
        commercePolicy={commercePolicy}
        referenceDate={referenceDate}
      />

      <div className="site-page-shell kv-pdp min-h-screen">
        {/* Breadcrumb */}
        <div className="site-breadcrumb-bar">
          <div className="max-w-7xl mx-auto px-3 py-2.5 sm:px-6 sm:py-4 lg:px-8">
            {/* One line on phones: links keep their width, the product name truncates. */}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-500 sm:gap-2 sm:text-sm">
              <Link href={localizedHref('/')} className="site-link-accent shrink-0">{t('common.home')}</Link>
              <span aria-hidden="true" className="shrink-0 text-slate-300">/</span>
              <Link href={localizedHref('/products')} className="site-link-accent shrink-0">{t('nav.products')}</Link>
              <span aria-hidden="true" className="shrink-0 text-slate-300">/</span>
              {product.category && (
                <>
                  {categoryHref ? (
                    <Link href={localizedHref(categoryHref)} className="site-link-accent max-w-[40vw] shrink-0 truncate sm:max-w-none">
                      {product.category.name}
                    </Link>
                  ) : (
                    <span className="max-w-[40vw] shrink-0 truncate sm:max-w-none">{product.category.name}</span>
                  )}
                  <span aria-hidden="true" className="shrink-0 text-slate-300">/</span>
                </>
              )}
              <span aria-current="page" className="min-w-0 truncate font-medium text-slate-900">{product.sku || product.name}</span>
            </nav>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-8 lg:items-start">
            {/* Product Images */}
            <div className="relative min-w-0">
            {onSale ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2 z-20 flex h-12 w-12 -rotate-6 flex-col items-center justify-center rounded-full border-2 border-[#1f1b18] bg-[var(--site-primary)] text-white shadow-[2px_2px_0_#1f1b18] sm:left-4 sm:top-4 sm:h-16 sm:w-16"
              >
                <span className="text-sm font-extrabold leading-none sm:text-lg">−{percentOff}%</span>
                <span className="mt-0.5 text-[9px] font-bold uppercase leading-none tracking-wider sm:text-[10px]">Sale</span>
              </span>
            ) : null}
            <ProductImageViewer
              images={images}
              productName={product.name}
              selectedImageIndex={selectedImageIndex}
              onImageChange={handleImageIndexChange}
				  fallbackImage={getDefaultProductImageWithSku(product.sku, '/images/default-product.svg')}
              productSku={product.sku}
              categoryName={categoryName}
            />
            {productVideos.length > 0 && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent(PLAY_PRODUCT_VIDEO_EVENT, { detail: 0 }))}
                className="pdp-btn mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border-2 border-[var(--site-ink)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--site-ink)] hover:bg-[var(--site-accent-soft)]"
              >
                <PlayCircleIcon className="h-5 w-5 text-red-600" aria-hidden="true" />
                {productVideos.length > 1 ? `Watch ${productVideos.length} videos` : 'Watch the video'}
              </button>
            )}
            </div>

            {/* Product Info */}
            <div className="site-detail-panel pdp-buybox mt-4 px-4 py-5 sm:mt-8 sm:px-6 sm:py-6 lg:mt-0">
              <div className="pdp-pill mb-2.5 inline-flex max-w-full items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--site-primary)] sm:mb-3 sm:px-3 sm:py-1 sm:text-xs">
                <span className="truncate">{categoryName}</span>
              </div>
              <h1 className="break-words text-xl font-bold leading-snug tracking-tight text-slate-950 sm:text-2xl lg:text-3xl">{computedHeading}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {reviewSummary.ratedCount > 0 && (
                  <a href="#reviews" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[var(--site-primary)]">
                    <RatingStars rating={reviewSummary.average} />
                    <span className="font-semibold text-slate-900">{reviewSummary.average.toFixed(1)}</span>
                    <span>({t('review.reviewsLink', { count: reviewSummary.ratedCount })})</span>
                  </a>
                )}
                <a href="#discussions" className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[var(--site-primary)]">
                  <span>Product Discussions &amp; Q&amp;A</span>
                </a>
              </div>

              <div className="mt-3">
                <h2 className="sr-only">{t('product.information')}</h2>
                {canPurchase ? (
                  <div>
                    {onSale ? (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--site-primary)] px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-white shadow-[2px_2px_0_#1f1b18] sm:px-2.5 sm:text-sm">
                          <TagIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                          {t('store.pdp.percentOff', { pct: percentOff })}
                        </span>
                        <span className="rounded-md bg-[#1f1b18] px-2 py-1 text-xs font-extrabold uppercase tracking-wide text-white sm:text-sm">
                          {promotion?.label?.trim() || t('store.pdp.onSale')}
                        </span>
                        {promotion?.show_countdown && promotion.ends_at ? (
                          <PromoCountdown to={promotion.ends_at} prefix="Offer ends in" className="text-sm font-semibold text-[var(--site-primary)]" />
                        ) : null}
                      </div>
                    ) : null}
                    <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-2xl font-bold tracking-tight text-[var(--site-primary)] sm:text-3xl">
                      <span>{formatCurrency(displayPrice)}</span>
                      {onSale ? (
                        <span className="text-base font-semibold text-slate-400 sm:text-lg">
                          <span className="sr-only">{t('store.pdp.was')} </span>
                          <s>{formatCurrency(displayComparePrice ?? 0)}</s>
                        </span>
                      ) : null}
                      {soldOut ? <span className="rounded-full bg-[var(--site-ink)] px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-white">{t('store.card.soldOut')}</span> : null}
                      {activeVariants.length > 1 && selectedVariant ? <span className="text-sm font-semibold text-slate-500">· {selectedVariant.name}</span> : null}
                    </p>
                    {onSale ? (
                      <p className="mt-2 inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-sm font-bold text-[var(--site-primary)]">
                        {t('store.pdp.youSave', { amount: formatCurrency(saving), pct: percentOff })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {!canPurchase ? (
                  <div>
                    <p className="text-xl font-bold text-[var(--site-primary)]">{t('product.contactForQuote')}</p>
                    <p className="mt-1 text-sm text-slate-600">{t('product.quotePriceHint')}</p>
                  </div>
                ) : null}
              </div>

              {canPurchase && activeVariants.length > 1 ? (
                <ProductConfigurator variants={activeVariants} selected={selectedVariant} onSelect={(v) => setSelectedVariantId(v.id)} />
              ) : null}

              {/* SKU */}
              <div className="mt-4 space-y-1">
                <p className="text-sm text-slate-500">SKU: <span className="font-semibold text-slate-900">{product.sku}</span></p>
              </div>

              {/* Actions: unified button system with backend-driven payment methods & social links. */}
              <div ref={actionsRef} className="mt-5 sm:mt-6">
                <ProductPurchaseActions
                  productId={product.id}
                  variantId={selectedVariant?.id ?? null}
                  canPurchase={canPurchase}
                  canBuy={canBuy}
                  soldOut={soldOut}
                  initialPaymentMethods={initialPaymentMethods}
                  initialWhatsAppUrl={initialWhatsAppUrl}
                  quoteEmailHref={quoteEmailHref}
                  addToCartLabel={t('common.addToCart')}
                  whatsAppLabel={t('product.whatsApp')}
                  emailForQuoteLabel={t('product.emailForQuote')}
                  payWithPayPalFallbackLabel={t('product.payWithPayPal')}
                  onAddToCart={handleAddToCart}
                  onExpressPayment={handleExpressPayment}
                  onWhatsApp={handleWhatsAppInquiry}
                />
              </div>

              {/* Key facts: answer-first summary rendered on the server for search and AI crawlers. */}
              <section className="product-key-facts mt-5 rounded-2xl border-2 border-[var(--site-ink)] bg-[var(--site-cream)] p-4 sm:mt-6 sm:p-5" aria-labelledby="key-facts-heading">
                <h2 id="key-facts-heading" className="kv-display text-lg font-extrabold text-[var(--site-ink)]">Key facts</h2>
                {leadSentence ? <p className="mt-2 text-sm leading-6 text-slate-700">{leadSentence}</p> : null}
                {keyFacts.length > 0 ? (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                    {keyFacts.map((fact) => (
                      <div key={fact.key} className="min-w-0">
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{fact.label}</dt>
                        <dd className="break-words text-sm font-semibold text-[var(--site-ink)]">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {boxContents.length > 0 ? (
                  <div className="mt-3 border-t border-dashed border-[var(--site-line)] pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">In the box</h3>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {boxContents.length} {boxContents.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {boxContents.slice(0, BOX_CHIPS).map((item, i) => {
                        const { name, qty } = splitBoxItem(item);
                        return (
                          <li key={`${item}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--site-line)] bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            <span className="truncate">{name}</span>
                            {qty ? <span className="shrink-0 font-mono text-[11px] font-bold text-slate-400">×{qty}</span> : null}
                          </li>
                        );
                      })}
                      {boxContents.length > BOX_CHIPS ? (
                        <li className="inline-flex rounded-full border border-[var(--site-ink)] bg-[var(--site-ink)] text-xs font-bold text-white">
                          <a href="#whats-in-the-box" className="px-2.5 py-0.5">
                            +{boxContents.length - BOX_CHIPS} more
                          </a>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}
              </section>

              {/* Free Worldwide Shipping + Optional DHL Express Promise */}
              <div className="mt-5 sm:mt-6 rounded-2xl border-2 border-[var(--site-ink)] bg-[#f4fbf6] p-4 shadow-[3px_3px_0_rgba(31,27,24,0.12)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <TruckIcon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-extrabold text-[var(--site-ink)]">
                      FREE Worldwide Tracked Shipping
                    </span>
                  </div>
                  <span className="rounded-full border border-emerald-700 bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                    $0.00 STANDARD
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  Every model engine &amp; kit includes <strong>free tracked standard shipping worldwide</strong> (protective foam export packing included).
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-[#fffbeb] px-3 py-2 text-xs text-amber-950">
                  <span>
                    <strong>Need DHL Express (Fast Shipping)?</strong> Extra shipping fee calculated separately —{' '}
                    <a href="mailto:service@kavten.com" className="font-bold underline">service@kavten.com</a> or request at checkout.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppInquiry(false)}
                    className="shrink-0 font-extrabold text-emerald-700 hover:underline"
                  >
                    Ask DHL Quote →
                  </button>
                </div>
              </div>

              {/* Shipping Calculator (shown only when global free shipping is turned off in admin) */}
              {shippingCountries.length > 0 && !freeShippingCodes.has('**') && (
                <div className="pdp-tile mt-5 rounded-lg border border-slate-200 bg-white p-3.5 sm:mt-6 sm:p-4">
                  <h3 className="text-sm font-semibold text-slate-950 flex items-center mb-3">
                    <TruckIcon className="h-4 w-4 mr-2 text-[var(--site-primary)]" />
                    {t('product.worldwideShipping')}
                  </h3>
                  <div className="relative" ref={countryDropdownRef}>
                    <div className="relative">
                      <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                      <input
                        ref={countryInputRef}
                        type="text"
                        placeholder={t('product.searchCountry')}
                        value={countrySearch}
                        onChange={(e) => {
                          setCountrySearch(e.target.value);
                          setCountryDropdownOpen(true);
                          if (!e.target.value) {
                            setShippingCountry('');
                            setShippingQuote(null);
                          }
                        }}
                        onFocus={() => setCountryDropdownOpen(true)}
                        className="site-input w-full py-2 pl-9 pr-8 text-sm"
                      />
                      {countrySearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setCountrySearch('');
                            setShippingCountry('');
                            setShippingQuote(null);
                            setCountryDropdownOpen(false);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd"/></svg>
                        </button>
                      )}
                    </div>
                    {countryDropdownOpen && (
                      <ul className="absolute z-20 mt-1 w-full max-h-48 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg">
                        {filteredCountries.length === 0 ? (
                          <li className="px-3 py-2 text-sm text-slate-500">{t('product.noCountries')}</li>
                        ) : (
                          filteredCountries.map((c) => (
                            <li
                              key={c.country_code}
                              onClick={() => selectCountry(c.country_code, c.country_name)}
                              className={`cursor-pointer px-3 py-2 text-sm hover:bg-blue-50 flex items-center justify-between ${
                                shippingCountry === c.country_code ? 'bg-blue-50 text-[var(--site-primary)] font-medium' : 'text-slate-900'
                              }`}
                            >
                              <span>{c.country_name}</span>
                              {freeShippingCodes.has(c.country_code) && (
                                <span className="text-xs text-green-600 font-medium">{t('product.free')}</span>
                              )}
                            </li>
                          ))
                        )}
                      </ul>
                    )}
                  </div>
                  {shippingCountry && (
                    <div className="mt-3">
                      {shippingLoading ? (
                        <div className="flex items-center text-sm text-slate-500">
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-700 mr-2" />
                          {t('contact.loading')}
                        </div>
                      ) : shippingError ? (
                        <p className="text-sm text-red-600">{shippingError}</p>
                      ) : freeShippingCodes.has(shippingCountry) ? (
                        <div className="inline-flex items-center rounded-md bg-green-50 px-2.5 py-1 text-sm font-semibold text-green-700">
                          <CheckIcon className="h-4 w-4 mr-1" />
                          <TruckIcon className="h-4 w-4 mr-1" />
                          {t('product.free')}
                        </div>
                      ) : shippingQuote ? (
                        <div className="flex items-baseline gap-2 text-sm text-slate-900">
                          <span className="text-base font-semibold">
                            {shippingQuote.currency === 'USD' ? '$' : shippingQuote.currency + ' '}
                            {shippingQuote.shipping_fee.toFixed(2)}
                          </span>
                          <span className="text-slate-500">
                            · {shippingQuote.billing_weight_kg ?? shippingQuote.weight_kg} kg
                          </span>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {/* Stock & Availability */}
              <div className="pdp-tile mt-5 space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 sm:mt-6 sm:space-y-3 sm:p-4">
                <div className="flex flex-wrap items-center text-sm">
                  {!soldOut ? (
                    <>
                      <CheckIcon className="h-4 w-4 text-green-600 mr-2 flex-shrink-0" />
                      <span className="text-green-700 font-medium">{t('product.inStock')}</span>
                      <span className="text-slate-500 ml-1">- {t('product.readyToShip')}</span>
                    </>
                  ) : (
                    <>
                      <NoSymbolIcon className="h-4 w-4 text-[var(--site-primary)] mr-2 flex-shrink-0" />
                      <span className="font-bold text-[var(--site-primary)]">{t('store.card.soldOut')}</span>
                      <span className="text-slate-500 ml-1">- {t('store.stock.cannotOrder')}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center text-sm text-slate-600">
                  <TruckIcon className="h-4 w-4 mr-2 flex-shrink-0" />
                  {t('product.worldwideShipping')}
                </div>
              </div>

              {/* Trust Badges */}
              <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
                <div className="site-subtle-card flex flex-col items-center p-2 text-center sm:p-3">
                  <ShieldCheckIcon className="mb-1 h-5 w-5 text-[var(--site-primary)] sm:h-6 sm:w-6" />
                  <span className="text-[11px] font-medium leading-tight text-slate-700 sm:text-xs">{policyConfirmed ? `${shownWarranty} Warranty` : t('store.why.4.title')}</span>
                </div>
                <div className="site-subtle-card flex flex-col items-center p-2 text-center sm:p-3">
                  <GlobeAltIcon className="mb-1 h-5 w-5 text-[var(--site-primary)] sm:h-6 sm:w-6" />
                  <span className="text-[11px] font-medium leading-tight text-slate-700 sm:text-xs">{t('product.worldwideShipping')}</span>
                </div>
                <div className="site-subtle-card flex flex-col items-center p-2 text-center sm:p-3">
                  <CheckIcon className="mb-1 h-5 w-5 text-[var(--site-primary)] sm:h-6 sm:w-6" />
                  <span className="text-[11px] font-medium leading-tight text-slate-700 sm:text-xs">{t('store.why.3.title')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Product Description — full width below the grid */}
          <div className="mt-6 space-y-6 sm:mt-12 sm:space-y-8">
            <ProductVideos videos={productVideos} productName={computedHeading} />
            {/* Main Description */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.description')}</h2>
              <div className="site-detail-panel pdp-panel-read p-4 sm:p-6">
                <ProductDescriptionBody description={descriptionToShow} />
              </div>
            </section>

            {/* Part details + any specification rows they don't already cover */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.specifications')}</h2>
              <div className="site-detail-panel product-specs p-3 sm:p-5">
                <dl className="grid sm:grid-cols-2 sm:gap-x-6">
                  {([
                    { k: 'sku', label: 'SKU', value: <span className="font-mono text-[13px]">{product.sku}</span> },
                    { k: 'brand', label: t('product.brand'), value: brandName || '-' },
                    {
                      k: 'category',
                      label: t('product.category'),
                      value: categoryHref ? (
                        <Link href={localizedHref(categoryHref)} className="site-link-accent">{categoryName}</Link>
                      ) : (
                        categoryName
                      ),
                    },
                    { k: 'condition', label: t('product.condition'), value: <span className="capitalize">{product.condition_type || 'new'}</span> },
                    ...(policyConfirmed ? [{ k: 'warranty', label: t('product.warranty'), value: shownWarranty }] : []),
                    ...(product.origin_country ? [{ k: 'origin', label: t('product.origin'), value: product.origin_country }] : []),
                    ...(product.certifications ? [{ k: 'certs', label: t('product.certifications'), value: product.certifications }] : []),
                    ...extraSpecs.map(([key, value]) => ({ k: `spec-${key}`, label: key, value })),
                  ] as Array<{ k: string; label: string; value: React.ReactNode }>).map((row) => (
                    <div key={row.k}>
                      <dt className="shrink-0 text-[13px] text-slate-500">{row.label}</dt>
                      <dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-950">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            {/* Official PDF Manuals & Wiring Diagrams (only shown for matched products) */}
            <ProductManualsSection manuals={product.manuals} productName={computedHeading} />

            {/* Only operator-written guidance; generated template text is hidden. */}
            {compatibilityText && (
              <section>
                <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.compatibility')}</h2>
                <div className="site-detail-panel p-4 sm:p-6">
                  <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700 sm:text-base">{compatibilityText}</p>
                </div>
              </section>
            )}

            {installationText && (
              <section>
                <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.installation')}</h2>
                <div className="site-detail-panel p-4 sm:p-6">
                  <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700 sm:text-base">{installationText}</p>
                </div>
              </section>
            )}

            {maintenanceText && (
              <section>
                <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.maintenance')}</h2>
                <div className="site-detail-panel p-4 sm:p-6">
                  <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700 sm:text-base">{maintenanceText}</p>
                </div>
              </section>
            )}

            {resourceLinks.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.downloads')}</h2>
                <div className="site-detail-panel p-4 sm:p-6">
                  <div className="flex flex-wrap gap-3">
                    {resourceLinks.map((resource) => (
                      <a
                        key={resource.label}
                        href={resource.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="site-secondary-action px-4 py-2 text-sm"
                      >
                        {resource.label}
                      </a>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Product FAQ */}
            <ProductFAQSection title={t('product.faq')} faqs={activeFaqs} />

            <ProductReviews productId={product.id} reviews={product.reviews} />

            <ProductDiscussions productId={product.id} productName={computedHeading} productSku={product.sku} productSlug={product.slug} />

            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.explore')}</h2>
              <div className="site-detail-panel p-4 sm:p-6 flex flex-wrap gap-2 text-[13px] sm:gap-3 sm:text-sm">
                <Link
                  href={localizedHref('/products')}
                  className="site-secondary-action px-3 py-1.5 sm:px-4 sm:py-2"
                >
                  {t('product.browseAll')}
                </Link>
                {categoryHref && (
                  <Link
                    href={localizedHref(categoryHref)}
                    className="site-secondary-action px-3 py-1.5 sm:px-4 sm:py-2"
                  >
                    {t('product.moreCategory', { category: categoryName })}
                  </Link>
                )}
                {product.brand && brandToSlug(product.brand) && (
                  <Link
                    href={localizedHref(`/brands/${brandToSlug(product.brand)}`)}
                    className="site-secondary-action px-3 py-1.5 sm:px-4 sm:py-2"
                  >
                    {t('product.moreBrand', { brand: product.brand })}
                  </Link>
                )}
                <Link href={localizedHref('/manuals')} className="site-secondary-action px-3 py-1.5 sm:px-4 sm:py-2">
                  PDF Manuals
                </Link>
                <Link href={localizedHref('/blog')} className="site-secondary-action px-3 py-1.5 sm:px-4 sm:py-2">
                  {t('nav.blog')}
                </Link>
              </div>
              {(() => {
                const matchedGuides = getRelatedGuidesForContext(
                  `${product.brand || ''} ${product.name || ''} ${categoryName || ''} ${product.category?.slug || ''}`,
                  3,
                );
                if (matchedGuides.length === 0) return null;
                return (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {matchedGuides.map((g) => (
                      <Link
                        key={g.slug}
                        href={localizedHref(`/blog/${g.slug}`)}
                        className="group rounded-xl border border-[#e5d8c4] bg-white px-3.5 py-3 transition-colors hover:border-[var(--site-primary)]"
                      >
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                          {g.badge}
                        </span>
                        <p className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-slate-900 group-hover:text-[var(--site-primary)]">
                          {g.title}
                        </p>
                      </Link>
                    ))}
                  </div>
                );
              })()}
            </section>
          </div>

          {/* Related Products */}
          {relatedProducts?.data?.length > 0 && (
            <div className="mt-8 sm:mt-12">
              <h2 className="mb-3 text-lg font-semibold text-slate-950 sm:mb-4 sm:text-xl">{t('product.related')}</h2>
              <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                {relatedProducts.data.map((relatedProduct) => (
                  <div key={relatedProduct.id} className="site-product-card min-w-0 p-3 sm:p-4">
                    <div className="site-product-media aspect-[4/3] w-full overflow-hidden rounded-md">
                      <Image
                        src={getProductImageUrl(
                          (relatedProduct.image_urls && relatedProduct.image_urls.length > 0) ? relatedProduct.image_urls : (relatedProduct.images || []),
                          getDefaultProductImageWithSku(relatedProduct.sku)
                        )}
                        alt={relatedProduct.name}
                        width={200}
                        height={200}
                        className="h-full w-full object-contain object-center p-2"
                      />
                    </div>
                    <div className="mt-2">
                      <Link
                        href={hasTranslationForLocale(relatedProduct.translations, locale)
                          ? localizedHref(`/products/${productPathSegment(relatedProduct)}`)
                          : `/products/${productPathSegment(relatedProduct)}`}
                        className="site-product-title line-clamp-2 break-words text-[13px] font-semibold sm:text-sm"
                      >
                        {relatedProduct.name}
                      </Link>
                      <p className="truncate text-xs text-slate-500 sm:text-sm">SKU: {relatedProduct.sku}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {canPurchase && showStickyBuy ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--site-ink)] bg-white/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(31,27,24,0.12)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-600">{product.name}</p>
              {soldOut ? (
                <p className="kv-display text-lg font-extrabold leading-tight text-[var(--site-primary)]">{t('store.card.soldOut')}</p>
              ) : (
                <p className="flex items-baseline gap-1.5 leading-tight">
                  <span className={`kv-display text-lg font-extrabold ${onSale ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]'}`}>{formatCurrency(displayPrice)}</span>
                  {onSale ? (
                    <>
                      <s className="text-xs font-semibold text-slate-400">{formatCurrency(displayComparePrice ?? 0)}</s>
                      <span className="self-center rounded bg-[var(--site-primary)] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-white">−{percentOff}%</span>
                    </>
                  ) : null}
                </p>
              )}
            </div>
            {soldOut ? (
              <button
                type="button"
                onClick={scrollToStockAlert}
                className="site-primary-action shrink-0 justify-center px-4 py-2.5 text-sm"
              >
                <BellAlertIcon className="mr-1.5 h-5 w-5" aria-hidden="true" />
                {t('store.stock.notifyButton')}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAddToCart}
                className="site-primary-action site-buy-action shrink-0 justify-center px-4 py-2.5 text-sm"
              >
                <ShoppingCartIcon className="mr-1.5 h-5 w-5" />
                {t('common.addToCart')}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
