'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bars3Icon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
  ShoppingBagIcon,
  UserIcon,
  XMarkIcon,
  ArrowRightIcon,
  ChatBubbleLeftRightIcon,
  BookOpenIcon,
  DocumentTextIcon,
  TruckIcon,
  EnvelopeIcon,
  InformationCircleIcon,
  LinkIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import { useCart } from '@/store/cart.store';
import { useCustomer } from '@/store/customer.store';
import { ProductService } from '@/services/product.service';
import { CategoryService } from '@/services/category.service';
import {
  DEFAULT_SITE_NAV_CONFIG,
  SiteNavService,
  type SiteNavConfig,
  type SiteNavItem,
} from '@/services/site-nav.service';
import { queryKeys } from '@/lib/react-query';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { localizeCategoryContent, localizeProductContent } from '@/lib/i18n/content';
import { STORE_CATEGORIES, categoryHref, categoryLabelKey, getCategoryTone } from '@/lib/store-catalog';
import CategoryIcon from '@/components/store/CategoryIcon';
import { cn, formatCurrency, getDefaultProductImageWithSku, getProductImageUrl, hasProductPrice, productPathSegment } from '@/lib/utils';
import type { Category, CategoryPreviewProduct, Product } from '@/types';

type NavChild = { id: number; slug: string; name: string; count: number; image?: string; description?: string };
type NavCategory = {
  id: number;
  slug: string;
  name: string;
  tone: string;
  count: number;
  image?: string;
  description?: string;
  children: NavChild[];
  previews: CategoryPreviewProduct[];
};

// Live navigation tree from the backend (/public/categories?with_previews=1), so
// categories added, renamed, reordered or disabled in the admin show up here
// automatically. STORE_CATEGORIES is only the first-paint / offline fallback.
function useNavCategories(): NavCategory[] {
  const { t, locale } = usePublicI18n();
  const { data } = useQuery({
    queryKey: [...queryKeys.categories.tree(), 'nav'] as const,
    queryFn: () => CategoryService.getCategories({ withPreviews: true }),
    staleTime: 10 * 60 * 1000,
  });

  return useMemo(() => {
    const label = (slug: string, fallback: string) => {
      const key = categoryLabelKey(slug);
      const value = t(key);
      return value && value !== key ? value : fallback;
    };
    const showDescriptions = locale === 'en';
    const live = Array.isArray(data) ? (data as Category[]).filter((node) => node && node.slug) : [];

    if (live.length > 0) {
      return live.map((raw, index) => {
        const node = localizeCategoryContent(raw, locale);
        const children = (raw.children || [])
          .filter((child) => child && child.slug && child.is_active !== false)
          .map((rawChild) => {
            const child = localizeCategoryContent(rawChild, locale);
            return {
              id: rawChild.id,
              slug: rawChild.slug,
              name: label(rawChild.slug, child.name || rawChild.name),
              count: rawChild.product_count || 0,
              image: rawChild.image_url || undefined,
              description: showDescriptions ? rawChild.description || undefined : undefined,
            };
          });
        return {
          id: raw.id,
          slug: raw.slug,
          name: label(raw.slug, node.name || raw.name),
          tone: getCategoryTone(raw.slug, index),
          count: raw.product_count || 0,
          image: raw.image_url || undefined,
          description: showDescriptions ? raw.description || undefined : undefined,
          children,
          previews: raw.preview_products || [],
        };
      });
    }

    return STORE_CATEGORIES.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: label(category.slug, category.slug),
      tone: category.tone,
      count: 0,
      children: category.children.map((child) => ({ id: child.id, slug: child.slug, name: label(child.slug, child.slug), count: 0 })),
      previews: [],
    }));
  }, [data, locale, t]);
}

const HUB_NAV_SLUG = '__site_hub__';

function useSiteNav(): SiteNavConfig {
  const { data } = useQuery({
    queryKey: ['public', 'site-nav'] as const,
    queryFn: () => SiteNavService.getPublic(),
    initialData: DEFAULT_SITE_NAV_CONFIG,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  return useMemo(() => {
    const cfg = data && Array.isArray(data.items) ? data : DEFAULT_SITE_NAV_CONFIG;
    const activeItems = (cfg.items || [])
      .filter((item) => item && item.enabled !== false && item.placement !== 'hidden' && item.label && item.href)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    return {
      hub_label: (cfg.hub_label || DEFAULT_SITE_NAV_CONFIG.hub_label).trim(),
      hub_subtitle: (cfg.hub_subtitle || DEFAULT_SITE_NAV_CONFIG.hub_subtitle).trim(),
      items: activeItems,
    };
  }, [data]);
}

function SiteNavIcon({ icon, className = 'h-5 w-5' }: { icon?: string; className?: string }) {
  switch (icon) {
    case 'community':
      return <ChatBubbleLeftRightIcon className={className} aria-hidden="true" />;
    case 'guides':
      return <BookOpenIcon className={className} aria-hidden="true" />;
    case 'manuals':
      return <DocumentTextIcon className={className} aria-hidden="true" />;
    case 'track':
      return <TruckIcon className={className} aria-hidden="true" />;
    case 'contact':
      return <EnvelopeIcon className={className} aria-hidden="true" />;
    case 'about':
      return <InformationCircleIcon className={className} aria-hidden="true" />;
    default:
      return <LinkIcon className={className} aria-hidden="true" />;
  }
}

function isExternalHref(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function HubMegaMenu({
  hubLabel,
  hubSubtitle,
  items,
  direction = 0,
  onNavigate,
}: {
  hubLabel: string;
  hubSubtitle: string;
  items: SiteNavItem[];
  direction?: number;
  onNavigate: () => void;
}) {
  const { href } = usePublicI18n();

  return (
    <div className="kv-container">
      <div className="kv-mega-panel overflow-hidden rounded-b-2xl border border-t-0 border-[#dfd4c4] bg-white shadow-[0_14px_30px_-22px_rgba(31,27,24,0.18)]">
        <div key={HUB_NAV_SLUG} className="kv-mega-swap" style={{ '--kv-dir': direction } as React.CSSProperties}>
          <div
            className="flex flex-wrap items-center gap-3.5 border-b border-[#efe7da] px-5 py-4 xl:px-6"
            style={{ background: 'linear-gradient(180deg, #ffffff 0%, #fcf7ee 100%)' }}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e3d7c6] bg-white text-[var(--site-primary)]">
              <Squares2X2Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="kv-display text-lg font-extrabold leading-tight text-[var(--site-ink)] xl:text-xl">
                  {hubLabel}
                </span>
                <span className="rounded-full border border-[#e4dacb] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[var(--site-muted)]">
                  {items.length} shortcuts
                </span>
              </div>
              {hubSubtitle ? (
                <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[var(--site-muted)]">{hubSubtitle}</p>
              ) : null}
            </div>
            <Link href={href('/community-help')} onClick={onNavigate} className="kv-btn kv-btn-red kv-btn-sm shrink-0">
              Explore {hubLabel} <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>

          <div className="p-5 xl:p-6">
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {items.map((item) => {
                const external = isExternalHref(item.href);
                const resolvedHref = external ? item.href : href(item.href);
                return (
                  <li key={item.key} className="min-w-0">
                    <Link
                      href={resolvedHref}
                      target={external ? '_blank' : undefined}
                      rel={external ? 'noopener noreferrer' : undefined}
                      onClick={onNavigate}
                      className="kv-mega-tile group flex h-full items-start gap-3.5 p-3.5"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e3d7c6] bg-white text-[var(--site-primary)] transition-colors group-hover:border-[var(--site-primary)]/40 group-hover:bg-[var(--site-primary)] group-hover:text-white">
                        <SiteNavIcon icon={item.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-extrabold text-[var(--site-ink)] group-hover:text-[var(--site-primary-strong)]">
                            {item.label}
                          </span>
                          {item.badge ? (
                            <span className="shrink-0 rounded-full border border-[#e3c363] bg-[var(--site-yellow)]/85 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[var(--site-ink)]">
                              {item.badge}
                            </span>
                          ) : null}
                          <ArrowRightIcon className="ml-auto h-3.5 w-3.5 shrink-0 -translate-x-1 text-[var(--site-primary)] opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100" />
                        </span>
                        {item.description ? (
                          <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-[var(--site-muted)]">
                            {item.description}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function SearchBox({ onDone, autoFocus = false }: { onDone?: () => void; autoFocus?: boolean }) {
  const { locale, t, href } = usePublicI18n();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const lookup = useCallback((value: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      try {
        const res = await ProductService.searchProducts(value.trim(), { page_size: 5 });
        setResults((res.data || []).map((product) => localizeProductContent(product, locale)));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
  }, [locale]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    router.push(href(`/products?search=${encodeURIComponent(query.trim())}`));
    setOpen(false);
    onDone?.();
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <form onSubmit={submit} className="flex h-12 items-center overflow-hidden rounded-full border-2 border-[var(--site-ink)]/80 bg-white shadow-[3px_3px_0_rgba(31,27,24,0.12)] focus-within:border-[var(--site-primary)] focus-within:shadow-[3px_3px_0_rgba(209,27,43,0.2)]">
        <MagnifyingGlassIcon className="ml-4 h-5 w-5 shrink-0 text-[var(--site-ink)]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          autoFocus={autoFocus}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            lookup(event.target.value);
          }}
          placeholder={t('store.searchPlaceholder')}
          aria-label={t('header.searchProducts')}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm font-medium text-[var(--site-ink)] outline-none placeholder:text-[var(--site-muted)]"
        />
        <button type="submit" className="mr-1.5 hidden h-9 rounded-full bg-[var(--site-primary)] px-4 text-xs font-bold uppercase tracking-wide text-white hover:bg-[var(--site-primary-strong)] sm:block">
          {t('header.search')}
        </button>
      </form>

      {open && query.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.6rem)] z-50 overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-white shadow-[5px_5px_0_var(--site-ink)]">
          {loading ? (
            <div className="px-4 py-5 text-center text-sm text-[var(--site-muted)]">{t('common.loading')}</div>
          ) : results.length > 0 ? (
            <ul>
              {results.map((product) => (
                <li key={product.id}>
                  <Link
                    href={href(`/products/${productPathSegment(product)}`)}
                    onClick={() => { setOpen(false); onDone?.(); }}
                    className="flex items-center gap-3 px-3 py-2.5 hover:bg-[var(--site-accent-soft)]"
                  >
                    <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--site-line)] bg-white">
                      <Image
                        src={getProductImageUrl(product.image_urls?.length ? product.image_urls : (product.images || []), getDefaultProductImageWithSku(product.sku))}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-contain p-1"
                      />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--site-ink)]">{product.name}</span>
                    <span className="shrink-0 text-sm font-extrabold text-[var(--site-primary)]">
                      {hasProductPrice(product) ? formatCurrency(product.price) : ''}
                    </span>
                  </Link>
                </li>
              ))}
              <li className="border-t-2 border-[var(--site-ink)]">
                <button type="button" onClick={submit} className="flex w-full items-center justify-center gap-2 bg-[var(--site-yellow)] px-4 py-3 text-sm font-bold">
                  {t('header.viewResults')} <ArrowRightIcon className="h-4 w-4" />
                </button>
              </li>
            </ul>
          ) : (
            <div className="px-4 py-5 text-center text-sm text-[var(--site-muted)]">{t('header.noProducts')}</div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function MegaMenu({ category, direction = 0, onNavigate }: { category: NavCategory; direction?: number; onNavigate: () => void }) {
  const { t, href } = usePublicI18n();
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => setActiveSlug(null), [category.slug]);

  // The panel frame stays mounted while the pointer moves between top-level
  // categories; only its height glides to fit the new content.
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const update = () => setHeight(el.offsetHeight);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeChild = category.children.find((child) => child.slug === activeSlug) || null;
  const childCount = category.children.length;
  const gridCols =
    childCount <= 4
      ? 'grid-cols-2 gap-3'
      : childCount <= 6
        ? 'grid-cols-2 gap-2.5 xl:grid-cols-3'
        : 'grid-cols-2 gap-2.5 xl:grid-cols-4';

  const spotlight = activeChild
    ? {
        name: activeChild.name,
        count: activeChild.count,
        image: activeChild.image || category.image,
        link: categoryHref(category.slug, activeChild.slug),
        description: activeChild.description,
      }
    : {
        name: category.name,
        count: category.count,
        image: category.image,
        link: categoryHref(category.slug),
        description: category.description,
      };

  const showPicksDefault = !activeChild && category.previews.length > 0;

  return (
    <div className="kv-container">
      <div className="kv-mega-panel overflow-hidden rounded-b-2xl border border-t-0 border-[#dfd4c4] bg-white shadow-[0_14px_30px_-22px_rgba(31,27,24,0.18)]">
        <div className="kv-mega-size" style={height ? { height } : undefined}>
        <div ref={innerRef}>
        <div key={category.slug} className="kv-mega-swap" style={{ '--kv-dir': direction } as React.CSSProperties}>
        {/* Clean warm category header bar — seamless transition from active white tab without any dark line */}
        <div
          className="flex flex-wrap items-center gap-3.5 border-b border-[#efe7da] px-5 py-4 xl:px-6"
          style={{ background: `linear-gradient(180deg, #ffffff 0%, color-mix(in srgb, ${category.tone} 30%, #ffffff) 100%)` }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e3d7c6] bg-white text-[var(--site-primary)]">
            <CategoryIcon slug={category.slug} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="kv-display text-lg font-extrabold leading-tight text-[var(--site-ink)] xl:text-xl">
                {category.name}
              </span>
              {category.count ? (
                <span className="rounded-full border border-[#e3c363] bg-[var(--site-yellow)]/90 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--site-ink)]">
                  {t('store.cats.items', { count: category.count })}
                </span>
              ) : null}
              {childCount ? (
                <span className="rounded-full border border-[#e4dacb] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[var(--site-muted)]">
                  {t('store.menu.subcategories', { count: childCount })}
                </span>
              ) : null}
            </div>
            {category.description ? (
              <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[var(--site-muted)]">{category.description}</p>
            ) : null}
          </div>
          <Link href={href(categoryHref(category.slug))} onClick={onNavigate} className="kv-btn kv-btn-red kv-btn-sm shrink-0">
            {t('store.shopAll')} {category.name} <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        {/* Body: prominent subcategory cards + interactive right spotlight / popular picks */}
        <div className="grid lg:grid-cols-[minmax(0,1fr)_19.5rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 p-5 xl:p-6">
            {childCount > 0 ? (
              <ul className={cn('grid', gridCols)}>
                {category.children.map((child) => (
                  <li key={child.slug} className="min-w-0">
                    <Link
                      href={href(categoryHref(category.slug, child.slug))}
                      onClick={onNavigate}
                      onMouseEnter={() => setActiveSlug(child.slug)}
                      onFocus={() => setActiveSlug(child.slug)}
                      data-active={activeSlug === child.slug ? 'true' : undefined}
                      className="kv-mega-tile group flex items-center gap-3 p-2.5"
                    >
                      <span
                        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--site-ink)]/15 bg-white"
                      >
                        {child.image ? (
                          <Image
                            src={child.image}
                            alt=""
                            fill
                            sizes="48px"
                            className="object-contain p-1 transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-[var(--site-primary)]">
                            <CategoryIcon slug={category.slug} className="h-5 w-5" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[13.5px] font-extrabold leading-tight text-[var(--site-ink)] group-hover:text-[var(--site-primary-strong)]">
                          {child.name}
                        </span>
                        <span className="mt-1.5 flex items-center gap-1.5">
                          {child.count ? (
                            <span className="inline-flex items-center rounded-full border border-[var(--site-ink)]/20 bg-white px-2 py-0.5 text-[11px] font-extrabold text-[var(--site-muted)] transition-colors group-hover:border-[var(--site-ink)] group-hover:bg-[var(--site-yellow)] group-hover:text-[var(--site-ink)]">
                              {t('store.cats.items', { count: child.count })}
                            </span>
                          ) : null}
                          <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 -translate-x-1 text-[var(--site-primary)] opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-data-[active=true]:translate-x-0 group-data-[active=true]:opacity-100" />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <aside className="hidden min-w-0 flex-col justify-between border-l border-[#efe7da] bg-[#fcf9f3] p-5 lg:flex">
            <div key={activeChild ? activeChild.slug : 'picks'} className="kv-mega-fade">
            {showPicksDefault ? (
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="kv-kicker !px-2.5 !py-0.5 !text-[10px]">{t('store.menu.popularPicks')}</span>
                  <span className="text-[11px] font-semibold text-[var(--site-muted)]">{t('store.menu.hoverHint')}</span>
                </div>
                <ul className="space-y-2.5">
                  {category.previews.slice(0, 2).map((product) => (
                    <li key={product.id}>
                      <Link
                        href={href(`/products/${productPathSegment({ slug: product.slug, sku: product.sku })}`)}
                        onClick={onNavigate}
                        className="kv-mega-pick group flex items-center gap-3 p-2.5"
                      >
                        <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--site-line)] bg-white">
                          {product.image_url ? (
                            <Image src={product.image_url} alt="" fill sizes="56px" className="object-contain p-1 transition-transform duration-200 group-hover:scale-105" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          {product.brand ? (
                            <span className="block truncate text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                              {product.brand}
                            </span>
                          ) : null}
                          <span className="line-clamp-2 text-xs font-bold leading-snug text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                            {product.name}
                          </span>
                          {product.price > 0 ? (
                            <span className="mt-1 flex items-baseline gap-1.5">
                              <span className="text-sm font-extrabold text-[var(--site-primary)]">{formatCurrency(product.price)}</span>
                              {product.compare_price && product.compare_price > product.price ? (
                                <span className="text-[11px] font-semibold text-[var(--site-muted)] line-through">
                                  {formatCurrency(product.compare_price)}
                                </span>
                              ) : null}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <Link
                href={href(spotlight.link)}
                onClick={onNavigate}
                className="group block overflow-hidden rounded-2xl border border-[#e2d6c5] bg-white transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[var(--site-primary)]/50 hover:shadow-[0_10px_22px_-16px_rgba(31,27,24,0.22)]"
              >
                <div className="relative h-36 border-b border-[#efe7da]" style={{ background: `color-mix(in srgb, ${category.tone} 45%, #ffffff)` }}>
                  <span className="absolute left-3 top-3 z-10 rounded-full border border-[#e3c363] bg-[var(--site-yellow)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-ink)]">
                    {t('store.menu.categorySpotlight')}
                  </span>
                  {spotlight.image ? (
                    <Image
                      key={spotlight.image}
                      src={spotlight.image}
                      alt={spotlight.name}
                      fill
                      sizes="304px"
                      className="object-contain p-3.5 mix-blend-multiply transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[var(--site-ink)]/50">
                      <CategoryIcon slug={category.slug} className="h-16 w-16" />
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-extrabold text-[var(--site-ink)]">{spotlight.name}</span>
                    {spotlight.count ? (
                      <span className="shrink-0 rounded-full bg-[var(--site-cream)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--site-ink)]">
                        {t('store.cats.items', { count: spotlight.count })}
                      </span>
                    ) : null}
                  </div>
                  {spotlight.description ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--site-muted)]">{spotlight.description}</p>
                  ) : null}
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)]">
                    {t('store.menu.exploreCategory', { name: spotlight.name })}
                    <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            )}
            </div>
          </aside>
        </div>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}

// Which nav item matches the current URL (locale prefixes such as /de/ are ignored).
function activeCategorySlug(pathname: string | null): string | null {
  const match = (pathname || '').match(/\/categories\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function isProductsIndex(pathname: string | null): boolean {
  return /^(\/[a-z]{2}(?:-[a-z]{2,4})?)?\/products\/?$/i.test(pathname || '');
}

const MEGA_OPEN_DELAY = 120; // hover intent before the first panel opens
const MEGA_SWITCH_DELAY = 80; // brushing over neighbours while open does not flip the panel
const MEGA_CLOSE_DELAY = 220; // grace period for diagonal moves and overshooting the edge

function CategoryBar({
  categories,
  siteNav,
  collapsed = false,
}: {
  categories: NavCategory[];
  siteNav: SiteNavConfig;
  collapsed?: boolean;
}) {
  const { t, href } = usePublicI18n();
  const pathname = usePathname();
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [shownSlug, setShownSlug] = useState<string | null>(null);
  const [direction, setDirection] = useState(0);
  const [indicator, setIndicator] = useState<{ left: number; width: number; glide: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());

  const pinnedItems = useMemo(
    () => siteNav.items.filter((item) => item.placement === 'category_pin'),
    [siteNav.items]
  );
  const hubItems = useMemo(
    () => siteNav.items.filter((item) => item.placement === 'category_hub'),
    [siteNav.items]
  );

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };
  const slotIndex = (slug: string | null) => {
    if (!slug) return -1;
    if (slug === HUB_NAV_SLUG) return categories.length;
    return categories.findIndex((category) => category.slug === slug);
  };
  const commit = (slug: string | null) => {
    const prev = openRef.current;
    openRef.current = slug;
    if (slug) {
      const from = slotIndex(prev);
      const to = slotIndex(slug);
      setDirection(from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1);
      setShownSlug(slug);
    }
    setOpenSlug(slug);
  };
  // Pointer moved onto a nav item: open / switch / close after a short intent delay.
  const intend = (slug: string | null) => {
    clearTimer();
    const current = openRef.current;
    if (current === slug) return;
    const delay = current ? (slug ? MEGA_SWITCH_DELAY : MEGA_CLOSE_DELAY) : slug ? MEGA_OPEN_DELAY : 0;
    if (!delay) {
      commit(slug);
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      commit(slug);
    }, delay);
  };
  const openNow = (slug: string | null) => {
    clearTimer();
    if (openRef.current !== slug) commit(slug);
  };
  const closeNow = () => {
    clearTimer();
    commit(null);
  };
  const scheduleClose = () => {
    clearTimer();
    if (!openRef.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      commit(null);
    }, MEGA_CLOSE_DELAY);
  };

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    openRef.current = null;
    setOpenSlug(null);
  }, [pathname]);
  useEffect(() => {
    if (!collapsed) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    openRef.current = null;
    setOpenSlug(null);
  }, [collapsed]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const panelOpen = Boolean(
    openSlug &&
      ((openSlug === HUB_NAV_SLUG && hubItems.length > 0) ||
        categories.some((category) => category.slug === openSlug && category.children.length > 0))
  );

  // White tab highlight glides between items instead of jumping.
  useEffect(() => {
    if (!panelOpen || !openSlug) {
      wasOpenRef.current = false;
      return;
    }
    const item = itemRefs.current.get(openSlug);
    if (!item) return;
    setIndicator({ left: item.offsetLeft, width: item.offsetWidth, glide: wasOpenRef.current });
    wasOpenRef.current = true;
  }, [openSlug, panelOpen]);
  useEffect(() => {
    const onResize = () => {
      const slug = openRef.current;
      const item = slug ? itemRefs.current.get(slug) : null;
      if (item) setIndicator({ left: item.offsetLeft, width: item.offsetWidth, glide: false });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const shown = shownSlug === HUB_NAV_SLUG ? null : categories.find((category) => category.slug === shownSlug && category.children.length > 0);
  const showHubPanel = shownSlug === HUB_NAV_SLUG && hubItems.length > 0;
  const currentSlug = activeCategorySlug(pathname);
  const onAllProducts = isProductsIndex(pathname);
  const normalizedPath = (pathname || '').replace(/^\/[a-z]{2}(?:-[a-z]{2,4})?(?=\/|$)/i, '') || '/';
  const isHubActive =
    normalizedPath === '/community-help' ||
    normalizedPath.startsWith('/community-help/') ||
    hubItems.some((item) => !isExternalHref(item.href) && normalizedPath.startsWith(item.href));

  return (
    <nav
      aria-label={t('header.primaryNavigation')}
      className="relative hidden h-12 border-y border-[var(--site-primary-strong)] bg-[var(--site-primary)] lg:block"
      onMouseLeave={scheduleClose}
      onKeyDown={(event) => { if (event.key === 'Escape') closeNow(); }}
    >
      <div className="kv-container flex h-full items-stretch">
        <Link
          href={href('/products')}
          className={cn('flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-3 text-xs font-extrabold uppercase tracking-wide text-white transition-colors xl:px-4 xl:text-[13px]', onAllProducts ? 'bg-[var(--site-primary-strong)]' : 'hover:bg-white/15')}
          aria-current={onAllProducts ? 'page' : undefined}
          onMouseEnter={() => intend(null)}
        >
          {t('store.allProducts')}
        </Link>
        <ul className="relative flex flex-1 items-stretch">
          <li
            aria-hidden="true"
            className="kv-nav-indicator"
            data-show={panelOpen ? 'true' : 'false'}
            data-glide={indicator?.glide ? 'true' : 'false'}
            style={indicator ? { width: indicator.width, transform: `translateX(${indicator.left}px)` } : undefined}
          />
          {categories.map((category) => {
            const isOpen = panelOpen && openSlug === category.slug;
            const isCurrent = currentSlug === category.slug;
            const hasChildren = category.children.length > 0;
            return (
              <li
                key={category.slug}
                ref={(node) => {
                  if (node) itemRefs.current.set(category.slug, node);
                  else itemRefs.current.delete(category.slug);
                }}
                className="relative flex shrink-0 grow"
                onMouseEnter={() => intend(hasChildren ? category.slug : null)}
              >
                <Link
                  href={href(categoryHref(category.slug))}
                  aria-expanded={hasChildren ? isOpen : undefined}
                  aria-haspopup={hasChildren ? 'true' : undefined}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'relative z-[2] flex flex-1 items-center justify-center gap-1 whitespace-nowrap px-2 py-3 text-[12.5px] font-bold text-white transition-colors duration-200 xl:px-2.5 xl:text-[13.5px]',
                    isOpen ? 'text-[var(--site-ink)]' : isCurrent ? 'bg-[var(--site-primary-strong)]' : 'hover:bg-white/15',
                  )}
                  onFocus={() => openNow(hasChildren ? category.slug : null)}
                >
                  {category.name}
                  {hasChildren ? <ChevronDownIcon className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-300', isOpen && 'rotate-180')} /> : null}
                </Link>
              </li>
            );
          })}

          {(pinnedItems.length > 0 || hubItems.length > 0) ? (
            <li aria-hidden="true" className="flex shrink-0 items-center px-1">
              <span className="h-4 w-px bg-white/30" />
            </li>
          ) : null}

          {pinnedItems.map((item) => {
            const external = isExternalHref(item.href);
            const resolvedHref = external ? item.href : href(item.href);
            const isCurrent = !external && normalizedPath.startsWith(item.href);
            return (
              <li
                key={item.key}
                className="relative flex shrink-0"
                onMouseEnter={() => intend(null)}
              >
                <Link
                  href={resolvedHref}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'relative z-[2] flex items-center justify-center gap-1 whitespace-nowrap px-2.5 py-3 text-[12.5px] font-bold text-white/95 transition-colors duration-200 xl:px-3 xl:text-[13.5px]',
                    isCurrent ? 'bg-[var(--site-primary-strong)] text-white' : 'hover:bg-white/15 hover:text-white',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}

          {hubItems.length > 0 ? (
            <li
              key={HUB_NAV_SLUG}
              ref={(node) => {
                if (node) itemRefs.current.set(HUB_NAV_SLUG, node);
                else itemRefs.current.delete(HUB_NAV_SLUG);
              }}
              className="relative flex shrink-0"
              onMouseEnter={() => intend(HUB_NAV_SLUG)}
            >
              <Link
                href={href('/community-help')}
                aria-expanded={panelOpen && openSlug === HUB_NAV_SLUG}
                aria-haspopup="true"
                aria-current={isHubActive ? 'page' : undefined}
                onClick={closeNow}
                onFocus={() => openNow(HUB_NAV_SLUG)}
                className={cn(
                  'relative z-[2] flex items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-3 text-[12.5px] font-bold text-white transition-colors duration-200 xl:px-3.5 xl:text-[13.5px]',
                  panelOpen && openSlug === HUB_NAV_SLUG
                    ? 'text-[var(--site-ink)]'
                    : isHubActive
                      ? 'bg-[var(--site-primary-strong)]'
                      : 'hover:bg-white/15',
                )}
              >
                <span>{siteNav.hub_label}</span>
                <ChevronDownIcon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 transition-transform duration-300',
                    panelOpen && openSlug === HUB_NAV_SLUG && 'rotate-180',
                  )}
                />
              </Link>
            </li>
          ) : null}
        </ul>
      </div>
      <div
        className={cn('kv-mega-shell absolute left-0 right-0 top-full z-40', panelOpen && 'is-open')}
        aria-hidden={panelOpen ? undefined : true}
        inert={!panelOpen || undefined}
        onMouseEnter={clearTimer}
      >
        {showHubPanel ? (
          <HubMegaMenu
            hubLabel={siteNav.hub_label}
            hubSubtitle={siteNav.hub_subtitle}
            items={hubItems}
            direction={direction}
            onNavigate={closeNow}
          />
        ) : shown ? (
          <MegaMenu category={shown} direction={direction} onNavigate={closeNow} />
        ) : null}
      </div>
    </nav>
  );
}

function MobileCategoryStrip({ categories, siteNav }: { categories: NavCategory[]; siteNav: SiteNavConfig }) {
  const { t, href } = usePublicI18n();
  const pathname = usePathname();
  const currentSlug = activeCategorySlug(pathname);
  const onAllProducts = isProductsIndex(pathname);
  const normalizedPath = (pathname || '').replace(/^\/[a-z]{2}(?:-[a-z]{2,4})?(?=\/|$)/i, '') || '/';
  const stripRef = useRef<HTMLDivElement>(null);

  // Bring the current chip into view without moving the page vertically.
  useEffect(() => {
    const strip = stripRef.current;
    const current = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !current) return;
    strip.scrollLeft = Math.max(0, current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2);
  }, [pathname]);

  const chip = (isCurrent: boolean) => cn(
    'shrink-0 rounded-full border-2 px-3 py-1 text-xs font-bold',
    isCurrent ? 'border-white bg-white text-[var(--site-primary)]' : 'border-white/80 text-white',
  );

  return (
    <div ref={stripRef} className="kv-scrollbar-none relative h-12 overflow-x-auto border-b border-[var(--site-primary-strong)] bg-[var(--site-primary)] lg:hidden">
      <div className="flex h-full w-max items-center gap-2 px-4">
        <Link href={href('/products')} aria-current={onAllProducts ? 'page' : undefined} className={chip(onAllProducts)}>
          {t('store.allProducts')}
        </Link>
        {categories.map((category) => {
          const isCurrent = currentSlug === category.slug;
          return (
            <Link key={category.slug} href={href(categoryHref(category.slug))} aria-current={isCurrent ? 'page' : undefined} className={chip(isCurrent)}>
              {category.name}
            </Link>
          );
        })}
        {siteNav.items.length > 0 ? (
          <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-white/35" />
        ) : null}
        {siteNav.items.map((item) => {
          const external = isExternalHref(item.href);
          const resolvedHref = external ? item.href : href(item.href);
          const isCurrent = !external && normalizedPath.startsWith(item.href);
          return (
            <Link
              key={item.key}
              href={resolvedHref}
              target={external ? '_blank' : undefined}
              rel={external ? 'noopener noreferrer' : undefined}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-xs font-bold',
                isCurrent ? 'border-white bg-white text-[var(--site-primary)]' : 'border-white/50 bg-white/10 text-white',
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function MobileDrawer({
  onClose,
  categories,
  siteNav,
  isAuthenticated,
  itemCount,
  onOpenCart,
}: {
  onClose: () => void;
  categories: NavCategory[];
  siteNav: SiteNavConfig;
  isAuthenticated: boolean;
  itemCount: number;
  onOpenCart: () => void;
}) {
  const { t, href } = usePublicI18n();
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const totalProducts = categories.reduce((sum, cat) => sum + (cat.count || 0), 0);

  // Build balanced 2-column utility links (no awkward dangling half-width orphan).
  const quickHelpLinks: Array<{ key: string; label: string; href: string; icon: string; external?: boolean }> = [
    ...siteNav.items.map((item) => ({
      key: item.key,
      label: item.label,
      href: isExternalHref(item.href) ? item.href : href(item.href),
      icon: item.icon,
      external: isExternalHref(item.href),
    })),
    { key: 'faq', label: t('store.footer.faq'), href: href('/faq'), icon: 'about' },
  ];
  if (quickHelpLinks.length % 2 === 1) {
    quickHelpLinks.push({
      key: 'shipping',
      label: 'Shipping',
      href: href('/shipping-policy'),
      icon: 'track',
    });
  }

  return (
    <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={t('header.mobileNavigation')}>
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-label={t('header.closeMenu')}
      />
      <div className="absolute inset-y-0 left-0 flex w-[min(23rem,88vw)] flex-col bg-[#faf5ec] shadow-2xl">
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#ebe1d1] bg-white/95 px-4 py-3 backdrop-blur">
          <Link href={href('/')} onClick={onClose} aria-label="Kavten">
            <Image src="/images/kavten-logo.png" alt="Kavten" width={120} height={63} className="h-9 w-auto" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#dfd2be] bg-[#faf5ec] text-[var(--site-ink)] transition-colors active:scale-95 hover:border-[var(--site-ink)]"
            aria-label={t('header.closeMenu')}
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3.5">
          {/* Search */}
          <div className="mb-4">
            <SearchBox onDone={onClose} />
          </div>

          {/* Primary Shop Shortcuts */}
          <div className="space-y-2.5">
            <Link
              href={href('/products')}
              onClick={onClose}
              className="flex min-h-[50px] items-center justify-between rounded-[14px] bg-[var(--site-primary)] px-4 py-3 text-white shadow-[0_8px_18px_-10px_rgba(215,25,42,0.75)] transition-transform active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5 text-[15px] font-extrabold">
                <Squares2X2Icon className="h-5 w-5 shrink-0 text-white/90" aria-hidden="true" />
                <span>{t('store.allProducts')}</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs font-bold text-white/90">
                {totalProducts > 0 ? (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px]">
                    {totalProducts.toLocaleString('en-US')}
                  </span>
                ) : null}
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href={href('/brands')}
                onClick={onClose}
                className="flex min-h-[44px] items-center justify-between rounded-[12px] border border-[#e5d9c6] bg-white px-3.5 py-2.5 text-[13px] font-bold text-[var(--site-ink)] shadow-[0_2px_8px_-6px_rgba(31,27,24,0.18)] transition-all active:scale-[0.98] active:bg-[#f7f0e4]"
              >
                <span>Shop by Brand</span>
                <ArrowRightIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
              </Link>
              <Link
                href={href('/deals')}
                onClick={onClose}
                className="flex min-h-[44px] items-center justify-between rounded-[12px] border border-[#f0d8a8] bg-[#fff9eb] px-3.5 py-2.5 text-[13px] font-bold text-[var(--site-ink)] shadow-[0_2px_8px_-6px_rgba(31,27,24,0.18)] transition-all active:scale-[0.98]"
              >
                <span>Deals &amp; Sale</span>
                <span className="rounded-full bg-[var(--site-primary)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">HOT</span>
              </Link>
            </div>
          </div>

          {/* Categories — Clean Unified Grouped List */}
          <div className="mt-5">
            <p className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--site-muted)]">
              {t('store.browseCategories')}
            </p>
            <ul className="divide-y divide-[#f1e8d9] overflow-hidden rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_6px_18px_-14px_rgba(31,27,24,0.22)]">
              {categories.map((category) => {
                const isOpen = expanded === category.slug;
                return (
                  <li key={category.slug}>
                    <div className="flex min-h-[54px] items-stretch">
                      <Link
                        href={href(categoryHref(category.slug))}
                        onClick={onClose}
                        className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 transition-colors active:bg-[#faf5ec]"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
                          style={{ backgroundColor: category.tone || '#fbf5ea' }}
                        >
                          <CategoryIcon slug={category.slug} className="h-[18px] w-[18px] text-[var(--site-primary)]" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold text-[var(--site-ink)]">
                          {category.name}
                        </span>
                        {category.count ? (
                          <span className="shrink-0 rounded-full bg-[#f5eee2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--site-muted)]">
                            {category.count}
                          </span>
                        ) : null}
                      </Link>
                      {category.children.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : category.slug)}
                          aria-expanded={isOpen}
                          aria-label={category.name}
                          className={cn(
                            'flex w-12 shrink-0 items-center justify-center border-l border-[#f1e8d9] text-[var(--site-muted)] transition-colors active:bg-[#f2e8d8]',
                            isOpen && 'bg-[#faf5ec] text-[var(--site-primary)]',
                          )}
                        >
                          <ChevronDownIcon className={cn('h-4 w-4 transition-transform duration-200', isOpen && 'rotate-180')} />
                        </button>
                      ) : null}
                    </div>

                    {isOpen ? (
                      <div className="border-t border-[#eee4d2] bg-[#faf5ec] px-3 py-2.5">
                        <ul className="space-y-1">
                          {category.children.map((child) => (
                            <li key={child.slug}>
                              <Link
                                href={href(categoryHref(category.slug, child.slug))}
                                onClick={onClose}
                                className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] bg-white/80 px-2.5 py-1.5 text-[13.5px] font-semibold text-[var(--site-ink)] transition-colors hover:bg-white active:bg-white"
                              >
                                <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-[8px] border border-[#ebe1d1] bg-white">
                                  {child.image ? <Image src={child.image} alt="" fill sizes="32px" className="object-contain p-0.5" /> : null}
                                </span>
                                <span className="min-w-0 flex-1 truncate">{child.name}</span>
                                {child.count ? (
                                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--site-muted)]">{child.count}</span>
                                ) : null}
                              </Link>
                            </li>
                          ))}
                        </ul>
                        <Link
                          href={href(categoryHref(category.slug))}
                          onClick={onClose}
                          className="mt-2 flex items-center justify-center gap-1 rounded-[10px] py-2 text-xs font-extrabold text-[var(--site-primary)] hover:bg-white/70"
                        >
                          <span>View all {category.name}</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Community & Support Grid */}
          <div className="mt-5">
            <p className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--site-muted)]">
              Community &amp; Help
            </p>
            <div className="grid grid-cols-2 gap-2">
              {quickHelpLinks.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noopener noreferrer' : undefined}
                  onClick={onClose}
                  className="flex min-h-[46px] items-center gap-2.5 rounded-[12px] border border-[#e5d9c6] bg-white px-3 py-2.5 text-[13px] font-bold text-[var(--site-ink)] shadow-[0_2px_8px_-6px_rgba(31,27,24,0.16)] transition-all active:scale-[0.98] active:bg-[#faf5ec]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fdf1ee] text-[var(--site-primary)]">
                    <SiteNavIcon icon={item.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 truncate">{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Account & Cart Utility Bar */}
        <div className="grid grid-cols-2 gap-2 border-t border-[#e8decb] bg-white/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <Link
            href={href(isAuthenticated ? '/account' : '/login')}
            onClick={onClose}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-[12px] border border-[#dfd2be] bg-[#faf5ec] px-3 py-2 text-xs font-extrabold text-[var(--site-ink)] active:scale-[0.98]"
          >
            <UserIcon className="h-4 w-4 text-[var(--site-ink)]" aria-hidden="true" />
            <span>{isAuthenticated ? t('header.myAccount') : t('header.login')}</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCart();
            }}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-[12px] bg-[var(--site-yellow)] px-3 py-2 text-xs font-extrabold text-[var(--site-ink)] active:scale-[0.98]"
          >
            <ShoppingBagIcon className="h-4 w-4" aria-hidden="true" />
            <span>
              {t('store.cart')}
              {itemCount > 0 ? ` (${itemCount})` : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

// Category bars follow the scroll: they tuck behind the sticky search row pixel by pixel,
// then snap fully open/closed once scrolling stops. Transform only, so layout never shifts.
// Once tucked away a toggle button (bars <-> X) can bring them back on demand.
function useCollapsibleBars(pathname: string | null) {
  const barsRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<() => void>(() => {});
  const [collapsed, setCollapsed] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    const el = barsRef.current;
    if (!el) return;
    const START = 120;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastY = Math.max(0, window.scrollY);
    let offset = 0;
    let manual = false;
    let manualTravel = 0;
    let frame = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let hideVis: ReturnType<typeof setTimeout> | undefined;
    const height = () => el.offsetHeight || 48;

    const apply = (next: number, animate: boolean) => {
      const h = height();
      offset = Math.min(h, Math.max(0, next));
      const ms = animate && !reduce ? 320 : 0;
      el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.22, 1, 0.36, 1)` : 'none';
      el.style.transform = `translate3d(0, ${-offset}px, 0)`;
      if (hideVis) clearTimeout(hideVis);
      if (offset >= h) hideVis = setTimeout(() => { el.style.visibility = 'hidden'; }, ms);
      else el.style.visibility = '';
      setCollapsed(offset > h / 2);
    };

    const snap = () => {
      if (manual) return;
      const h = height();
      if (offset <= 0 || offset >= h) return;
      const canHide = Math.max(0, window.scrollY) - START >= h;
      apply(canHide && offset > h / 2 ? h : 0, true);
    };

    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      lastY = y;
      if (manual) {
        if (y <= START) { manual = false; setManualOpen(false); return; }
        manualTravel = delta > 0 ? manualTravel + delta : 0;
        if (manualTravel > 120) {
          manual = false;
          manualTravel = 0;
          setManualOpen(false);
          apply(height(), true);
        }
        return;
      }
      if (delta === 0) return;
      const cap = Math.max(0, y - START);
      const target = Math.min(height(), Math.max(0, Math.min(cap, offset + delta)));
      if (target === offset) return;
      apply(target, Math.abs(target - offset) > 24);
      if (idle) clearTimeout(idle);
      idle = setTimeout(snap, 140);
    };

    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update); };

    toggleRef.current = () => {
      if (idle) clearTimeout(idle);
      if (manual) {
        manual = false;
        setManualOpen(false);
        apply(height(), true);
      } else {
        manual = true;
        manualTravel = 0;
        setManualOpen(true);
        apply(0, true);
      }
    };

    setManualOpen(false);
    apply(0, false);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      if (idle) clearTimeout(idle);
      if (hideVis) clearTimeout(hideVis);
    };
  }, [pathname]);

  const toggleBars = useCallback(() => toggleRef.current(), []);
  return { barsRef, collapsed, manualOpen, toggleBars };
}

export function Header() {
  const { t, href } = usePublicI18n();
  const { itemCount, toggleCart } = useCart();
  const { isAuthenticated } = useCustomer();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const navCategories = useNavCategories();
  const siteNav = useSiteNav();
  const pathname = usePathname();
  const { barsRef, collapsed, manualOpen, toggleBars } = useCollapsibleBars(pathname);
  const showToggle = collapsed || manualOpen;

  useEffect(() => setMounted(true), []);

  return (
    <>
      <header className="sticky top-0 z-50">
      <div className={cn('relative z-10 border-b border-[var(--site-line)] bg-white transition-shadow duration-300', collapsed && 'shadow-[0_6px_18px_-12px_rgba(31,27,24,0.45)]')}>
        <div className="kv-container relative flex items-center gap-3 py-2.5 sm:gap-6 md:py-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d9ccb7] bg-[#faf5ec] text-[var(--site-ink)] shadow-[0_2px_6px_-4px_rgba(31,27,24,0.3)] transition-all active:scale-95 hover:border-[var(--site-ink)] lg:hidden"
            aria-label={t('header.openMenu')}
          >
            <Bars3Icon className="h-5 w-5" />
          </button>
          <div
            className={cn(
              'hidden shrink-0 overflow-hidden transition-[max-width,margin,opacity] duration-300 ease-out motion-reduce:transition-none lg:block',
              showToggle ? 'max-w-12 opacity-100' : 'pointer-events-none -mr-6 max-w-0 opacity-0',
            )}
          >
            <button
              type="button"
              onClick={toggleBars}
              tabIndex={showToggle ? 0 : -1}
              aria-expanded={manualOpen}
              aria-label={manualOpen ? t('header.closeMenu') : t('header.openMenu')}
              className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--site-primary-strong)] bg-[var(--site-primary)] text-white transition-colors hover:bg-[var(--site-primary-strong)]"
            >
              <Bars3Icon className={cn('absolute h-5 w-5 transition-all duration-300 motion-reduce:transition-none', manualOpen ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100')} />
              <XMarkIcon className={cn('absolute h-5 w-5 transition-all duration-300 motion-reduce:transition-none', manualOpen ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0')} />
            </button>
          </div>
          <Link href={href('/')} className="shrink-0 max-md:absolute max-md:left-1/2 max-md:-translate-x-1/2" aria-label="Kavten">
            <Image src="/images/kavten-logo.png" alt="Kavten" width={260} height={137} priority className="h-11 w-auto sm:h-14" />
          </Link>
          <div className="hidden flex-1 md:block">
            <SearchBox />
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link
              href={href(mounted && isAuthenticated ? '/account' : '/login')}
              aria-label={mounted && isAuthenticated ? t('header.myAccount') : t('header.login')}
              className="flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)]/80 bg-white px-3 py-2 text-sm font-bold hover:bg-[var(--site-accent-soft)]"
            >
              <UserIcon className="h-5 w-5" aria-hidden="true" />
              <span className="hidden xl:inline">{mounted && isAuthenticated ? t('header.myAccount') : t('header.login')}</span>
            </Link>
            <button
              type="button"
              onClick={toggleCart}
              className="relative flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)]/85 bg-[var(--site-yellow)] px-3 py-2 text-sm font-bold text-[var(--site-ink)] shadow-[3px_3px_0_rgba(31,27,24,0.14)] hover:-translate-y-0.5"
              aria-label={t('header.cart')}
            >
              <ShoppingBagIcon className="h-5 w-5" />
              <span className="hidden sm:inline">{t('store.cart')}</span>
              {mounted && itemCount > 0 ? (
                <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/85 bg-[var(--site-primary)] px-1 text-[11px] font-extrabold text-white">
                  {itemCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
        <div className="kv-container pb-2.5 md:hidden">
          <SearchBox />
        </div>
      </div>

      {/* Category bars hang under the sticky row and slide behind it on scroll down. */}
      <div ref={barsRef} className="absolute inset-x-0 top-full z-0 will-change-transform">
        <CategoryBar categories={navCategories} siteNav={siteNav} collapsed={collapsed} />
        {/* Mobile category strip keeps every category one tap away. */}
        <MobileCategoryStrip categories={navCategories} siteNav={siteNav} />
      </div>
      </header>
      {/* Reserves the category bar height so page content starts below it. */}
      <div aria-hidden="true" className="h-12 shrink-0 bg-[var(--site-primary)]" />

      {drawerOpen ? (
        <MobileDrawer
          onClose={() => setDrawerOpen(false)}
          categories={navCategories}
          siteNav={siteNav}
          isAuthenticated={isAuthenticated}
          itemCount={mounted ? itemCount : 0}
          onOpenCart={toggleCart}
        />
      ) : null}
    </>
  );
}

export default Header;

