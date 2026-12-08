'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowsPointingOutIcon,
  CameraIcon,
  ChatBubbleLeftRightIcon,
  CheckBadgeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EnvelopeIcon,
  KeyIcon,
  PhotoIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import type { AxiosError } from 'axios';
import type { ProductReview } from '@/types';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { useCustomer } from '@/store/customer.store';
import { authUtils } from '@/lib/api';
import {
  parseReviewImages,
  ReviewService,
  type GuestReviewCodeResult,
} from '@/services/review.service';
import { TurnstileService } from '@/services/turnstile.service';
import TurnstileWidget, { type TurnstileWidgetHandle } from '@/components/common/TurnstileWidget';

const REVIEWS_PER_PAGE = 4;
const MAX_REVIEW_PHOTOS = 5;
const STAR_GOLD = '#f59e0b';

export function RatingStars({ rating, className = 'h-4 w-4' }: { rating: number; className?: string }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) =>
        star <= rounded ? (
          <StarIconSolid
            key={star}
            className={`kv-star-gold ${className}`}
            style={{ color: STAR_GOLD }}
          />
        ) : (
          <StarIcon key={star} className={`${className} text-slate-300`} />
        ),
      )}
    </span>
  );
}

/**
 * Reviews transcribed from another marketplace (source set, no matching order)
 * stay visible but never feed the rating this page advertises. Google only
 * accepts the store's own, order-backed reviews for rating snippets, so the
 * headline rating and the JSON-LD aggregateRating must use the same subset.
 */
export function summarizeReviews(reviews?: ProductReview[]) {
  const approved = (reviews || []).filter((r) => r.is_approved);
  const rated = approved.filter((r) => r.is_verified || !r.source);
  const average = rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : 0;
  return { approved, rated, count: approved.length, ratedCount: rated.length, average };
}

function apiErrorMessage(error: unknown): string {
  const axiosError = error as AxiosError<{ message?: string }>;
  return axiosError?.response?.data?.message || (error instanceof Error ? error.message : '');
}

function buyerInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface GalleryPhotoItem {
  url: string;
  reviewId: number;
  customerName: string;
  rating: number;
  title: string;
  isVerified: boolean;
}

/**
 * Inline photo carousel inside each review card:
 * - Desktop: sits cleanly in the right column (300–340px wide, 4:3 aspect)
 * - Mobile: full-width 4:3 below review copy, with both touch swipe & tap arrows
 * - Always allows flipping one-by-one via Left/Right arrows and clicking to zoom in Lightbox
 */
function ReviewPhotoCarousel({
  images,
  reviewerName,
  onOpenLightbox,
}: {
  images: string[];
  reviewerName: string;
  onOpenLightbox: (url: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const safeIdx = Math.min(idx, Math.max(0, images.length - 1));
  const currentUrl = images[safeIdx];
  const hasMultiple = images.length > 1;

  const prev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIdx((i) => (i - 1 + images.length) % images.length);
  };
  const next = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIdx((i) => (i + 1) % images.length);
  };

  return (
    <div
      className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#e3d7c3] bg-[#181513] select-none"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (!hasMultiple || touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const dx = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 40) {
          if (dx < 0) setIdx((i) => (i + 1) % images.length);
          else setIdx((i) => (i - 1 + images.length) % images.length);
        }
      }}
    >
      <button
        type="button"
        onClick={() => onOpenLightbox(currentUrl)}
        aria-label={`View full size photo ${safeIdx + 1} by ${reviewerName}`}
        className="block h-full w-full cursor-zoom-in focus:outline-none"
      >
        <img
          src={currentUrl}
          alt={`${reviewerName} review photo ${safeIdx + 1}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </button>

      {/* Top-right counter badge */}
      {hasMultiple && (
        <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
          {safeIdx + 1} / {images.length}
        </span>
      )}

      {/* Left / Right Navigation Arrows */}
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={prev}
            aria-label="Previous review photo"
            className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-md backdrop-blur-sm transition hover:bg-black/85 active:scale-95 sm:h-9 sm:w-9"
          >
            <ChevronLeftIcon className="h-4 w-4 stroke-[2.5] sm:h-5 sm:w-5" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Next review photo"
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-md backdrop-blur-sm transition hover:bg-black/85 active:scale-95 sm:h-9 sm:w-9"
          >
            <ChevronRightIcon className="h-4 w-4 stroke-[2.5] sm:h-5 sm:w-5" />
          </button>
        </>
      )}

      {/* Bottom Controls: Dots + Fullscreen Expand Button */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/65 via-black/20 to-transparent px-3 pb-2.5 pt-6">
        <div className="pointer-events-auto flex items-center gap-1.5">
          {hasMultiple &&
            images.map((u, i) => (
              <button
                key={u}
                type="button"
                aria-label={`Show photo ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIdx(i);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(currentUrl);
          }}
          aria-label="Open photo in fullscreen"
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-sm transition hover:bg-black/85"
        >
          <ArrowsPointingOutIcon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Zoom</span>
        </button>
      </div>
    </div>
  );
}

export function ReviewPhotoPicker({
  images,
  onChange,
  uploadFile,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  uploadFile: (file: File) => Promise<string>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErr('');
    const remaining = MAX_REVIEW_PHOTOS - images.length;
    if (remaining <= 0) {
      setErr(`You can attach up to ${MAX_REVIEW_PHOTOS} photos.`);
      return;
    }
    const picked = Array.from(fileList).slice(0, remaining);
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of picked) {
        if (file.size > 8 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds 8 MB limit.`);
        }
        const url = await uploadFile(file);
        uploaded.push(url);
      }
      onChange([...images, ...uploaded].slice(0, MAX_REVIEW_PHOTOS));
    } catch (e) {
      setErr(apiErrorMessage(e) || 'Photo upload failed. Please try a JPG, PNG, or WebP image.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <CameraIcon className="h-4 w-4" style={{ color: '#d97706' }} />
          Add Photos (optional, up to {MAX_REVIEW_PHOTOS})
        </span>
        <span className="text-[11px] font-medium text-slate-500">
          {images.length} / {MAX_REVIEW_PHOTOS}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {images.map((url, idx) => (
          <div
            key={url}
            className="group relative h-16 w-16 overflow-hidden rounded-xl border border-[#dfd3c0] bg-slate-100 sm:h-[72px] sm:w-[72px]"
          >
            <img src={url} alt={`Review photo ${idx + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(images.filter((u) => u !== url))}
              aria-label="Remove photo"
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-red-600"
            >
              <XMarkIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {images.length < MAX_REVIEW_PHOTOS && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#d7cab4] bg-white text-[11px] font-bold text-slate-600 transition hover:border-[var(--site-ink)] hover:text-[var(--site-ink)] disabled:opacity-60 sm:h-[72px] sm:w-[72px]"
          >
            <PhotoIcon className="h-5 w-5 text-slate-400" />
            <span>{uploading ? '...' : 'Add'}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        onChange={(e) => void handleFiles(e.target.files)}
        className="hidden"
      />
      {err && <p className="mt-1.5 text-xs font-medium text-red-600">{err}</p>}
    </div>
  );
}

interface ProductReviewsProps {
  productId: number;
  reviews?: ProductReview[];
}

export default function ProductReviews({ productId, reviews }: ProductReviewsProps) {
  const { locale, t, href } = usePublicI18n();
  const { approved, rated, count, ratedCount, average } = useMemo(() => summarizeReviews(reviews), [reviews]);

  const [page, setPage] = useState(1);
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [photosOnly, setPhotosOnly] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const firstReviewRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef(false);
  const { isAuthenticated } = useCustomer();

  useEffect(() => setMounted(true), []);
  const loggedIn = mounted && isAuthenticated && authUtils.isCustomerAuthenticated();

  const reviewsWithImages = useMemo(
    () =>
      approved.map((r) => ({
        review: r,
        imageList: parseReviewImages(r.images),
      })),
    [approved]
  );

  const allGalleryPhotos = useMemo<GalleryPhotoItem[]>(() => {
    const out: GalleryPhotoItem[] = [];
    for (const { review, imageList } of reviewsWithImages) {
      for (const url of imageList) {
        out.push({
          url,
          reviewId: review.id,
          customerName: review.customer_name,
          rating: review.rating,
          title: review.review_title || '',
          isVerified: review.is_verified,
        });
      }
    }
    return out;
  }, [reviewsWithImages]);

  const photoReviewCount = useMemo(
    () => reviewsWithImages.filter((x) => x.imageList.length > 0).length,
    [reviewsWithImages]
  );

  const distribution = useMemo(() => {
    const buckets = [0, 0, 0, 0, 0];
    for (const r of rated) buckets[Math.min(5, Math.max(1, r.rating)) - 1] += 1;
    return buckets;
  }, [rated]);

  const filtered = useMemo(() => {
    return reviewsWithImages.filter(({ review, imageList }) => {
      if (starFilter !== null && review.rating !== starFilter) return false;
      if (photosOnly && imageList.length === 0) return false;
      return true;
    });
  }, [reviewsWithImages, starFilter, photosOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / REVIEWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * REVIEWS_PER_PAGE;
    return filtered.slice(start, start + REVIEWS_PER_PAGE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(1);
  }, [starFilter, photosOnly, productId]);

  // After React commits the newly paginated reviews, jump cleanly to the first review card
  // without smooth-scroll stutter fighting DOM height reflow or parallax layers.
  useEffect(() => {
    if (!pendingScrollRef.current) return;
    pendingScrollRef.current = false;
    const raf = window.requestAnimationFrame(() => {
      const el = firstReviewRef.current;
      if (!el) return;
      const targetTop = Math.max(0, window.scrollY + el.getBoundingClientRect().top - 92);
      window.scrollTo({ top: targetTop, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [safePage]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % allGalleryPhotos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) =>
          i === null ? null : (i - 1 + allGalleryPhotos.length) % allGalleryPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, allGalleryPhotos.length]);

  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    if (clamped === safePage) return;
    pendingScrollRef.current = true;
    setPage(clamped);
  };

  const openPhotoInLightbox = (reviewId: number, url: string) => {
    const idx = allGalleryPhotos.findIndex((p) => p.reviewId === reviewId && p.url === url);
    if (idx >= 0) setLightboxIndex(idx);
  };

  const dateLocale = locale === 'zh' ? 'zh-CN' : locale;
  const returnPath = mounted ? `${window.location.pathname}#reviews` : '/account';
  const loginHref = `${href('/login')}?returnUrl=${encodeURIComponent(returnPath)}`;
  const moderationNote = t('review.moderationNote');

  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * REVIEWS_PER_PAGE + 1;
  const endIdx = Math.min(filtered.length, safePage * REVIEWS_PER_PAGE);

  // With no approved reviews this block is an empty template repeated on every
  // product page. Hide it for guests and crawlers; signed-in customers still get
  // the form to leave the first review.
  if (count === 0 && !loggedIn) return null;

  return (
    <section id="reviews" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">{t('product.reviews')}</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
            <CheckBadgeIcon className="h-3.5 w-3.5" />
            Verified Buyers Only
          </span>
        </div>
        <a
          href="#discussions"
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--site-primary)] hover:underline sm:text-sm"
        >
          <ChatBubbleLeftRightIcon className="h-4 w-4" />
          Have a question? Ask in Product Discussions
        </a>
      </div>

      <div className="site-detail-panel p-4 sm:p-6">
        {/* Top Summary + Action Grid — Compact, well-proportioned on desktop & mobile */}
        <div className="grid gap-4 md:grid-cols-[minmax(240px,275px)_1fr] md:items-stretch md:gap-5">
          {/* Left: Rating Summary & Interactive Gold Breakdown Bars */}
          <div className="flex flex-col justify-center rounded-2xl border border-[#efe5d5] bg-[#fffdf9] p-4">
            {ratedCount > 0 ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 md:block">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-4xl font-extrabold leading-none tracking-tight text-slate-950">
                        {average.toFixed(1)}
                      </span>
                      <span className="text-sm font-semibold text-slate-400">/ 5</span>
                    </div>
                    <div className="mt-1.5">
                      <RatingStars rating={average} className="h-5 w-5" />
                      <span className="sr-only">{t('review.stars', { count: average.toFixed(1) })}</span>
                    </div>
                  </div>
                  <p className="text-right text-xs font-medium text-slate-600 md:mt-1 md:text-left">
                    {ratedCount === 1
                      ? t('review.basedOnOne')
                      : t('review.basedOn', { count: ratedCount })}
                  </p>
                </div>

                {/* Clickable Gold Rating Distribution Bars */}
                <div className="space-y-1">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const n = distribution[star - 1];
                    const pct = ratedCount ? Math.round((n / ratedCount) * 100) : 0;
                    const active = starFilter === star;
                    return (
                      <button
                        key={star}
                        type="button"
                        disabled={n === 0 && !active}
                        onClick={() => setStarFilter((prev) => (prev === star ? null : star))}
                        title={n > 0 ? `Filter by ${star}-star reviews` : undefined}
                        className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-0.5 text-xs transition ${
                          active
                            ? 'bg-[#fef3c7] font-bold text-slate-950 ring-1 ring-[#f59e0b]'
                            : n > 0
                              ? 'text-slate-700 hover:bg-[#f8f2e7]'
                              : 'cursor-default text-slate-400'
                        }`}
                      >
                        <span className="inline-flex w-8 shrink-0 items-center gap-0.5 font-semibold">
                          <span>{star}</span>
                          <StarIconSolid
                            className="kv-star-gold h-3.5 w-3.5"
                            style={{ color: STAR_GOLD }}
                          />
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#efe7da]">
                          <span
                            className="block h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, #fbbf24 0%, #f59e0b 100%)',
                            }}
                          />
                        </span>
                        <span className="w-5 shrink-0 text-right font-semibold tabular-nums">{n}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-center py-2">
                <RatingStars rating={0} className="h-5 w-5" />
                <p className="mt-2 text-sm font-semibold text-slate-900">No ratings yet</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{t('review.none')}</p>
              </div>
            )}
          </div>

          {/* Right: Structured Action / Review Composer Card — Zero awkward empty space */}
          <div className="flex flex-col">
            {loggedIn ? (
              <ReviewForm productId={productId} moderationNote={moderationNote} />
            ) : (
              <div className="flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-[#e3d7c3] bg-[#fffcf7] p-4 sm:p-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2 border-b border-[#ece2d3] pb-2.5">
                    <button
                      type="button"
                      onClick={() => setGuestMode(false)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                        !guestMode
                          ? 'bg-[var(--site-ink)] text-white'
                          : 'border border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                      }`}
                    >
                      Sign in to Review
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestMode(true)}
                      className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                        guestMode
                          ? 'bg-[var(--site-ink)] text-white'
                          : 'border border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                      }`}
                    >
                      <KeyIcon className="h-3.5 w-3.5" />
                      Bought as a Guest? Verify Order #
                    </button>
                  </div>

                  {!guestMode ? (
                    <div className="space-y-3 text-sm text-slate-700">
                      <div className="flex items-start gap-2.5">
                        <CheckBadgeIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                        <div>
                          <p className="font-bold text-slate-950">
                            Only verified Kavten buyers can submit a product review.
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            Sign in with your checkout account to verify your order automatically — or switch to &ldquo;Verify Order #&rdquo; if you checked out as a guest.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
                          <CheckBadgeIcon className="h-3.5 w-3.5 text-green-600" />
                          100% Order-Verified
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
                          <CameraIcon className="h-3.5 w-3.5" style={{ color: '#d97706' }} />
                          Up to 5 Photos
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
                          <SparklesIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                          Real Builder Feedback
                        </span>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        <Link
                          href={loginHref}
                          className="site-primary-action inline-flex items-center justify-center px-4 py-2 text-sm"
                        >
                          {t('review.signIn')}
                        </Link>
                        <a
                          href="#discussions"
                          className="site-secondary-action inline-flex items-center justify-center px-3.5 py-2 text-xs font-bold"
                        >
                          Not a buyer yet? Ask in Discussions ↓
                        </a>
                      </div>
                    </div>
                  ) : (
                    <GuestOrderReviewFlow productId={productId} />
                  )}
                </div>

                <p className="flex items-center gap-1.5 border-t border-[#efe4d2] pt-2.5 text-xs text-slate-500">
                  <ShieldCheckIcon className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{moderationNote}</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Customer Photos Gallery Strip (when any approved review includes photos) */}
        {allGalleryPhotos.length > 0 && (
          <div className="mt-5 border-t border-[#efe5d4] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CameraIcon className="h-4 w-4" style={{ color: '#d97706' }} />
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800 sm:text-sm sm:normal-case sm:tracking-normal">
                  Customer Photos ({allGalleryPhotos.length})
                </h3>
              </div>
              {allGalleryPhotos.length > 8 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="text-xs font-bold text-[var(--site-primary)] hover:underline"
                >
                  View all →
                </button>
              )}
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-8 sm:overflow-visible">
              {allGalleryPhotos.slice(0, 8).map((item, idx) => {
                const isLastWithMore = idx === 7 && allGalleryPhotos.length > 8;
                return (
                  <button
                    key={`${item.reviewId}-${item.url}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-xl border border-[#e3d7c3] bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#f59e0b] sm:aspect-square sm:h-auto sm:w-full"
                  >
                    <img
                      src={item.url}
                      alt={item.title || `Buyer photo by ${item.customerName}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    {isLastWithMore ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-extrabold text-white">
                        +{allGalleryPhotos.length - 7}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter Bar + Paginated Editorial Review Cards */}
        {count > 0 && (
          <div ref={firstReviewRef} className="mt-5 scroll-mt-24 border-t border-[#efe5d4] pt-4">
            {/* Compact Filter Pills & Counter */}
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setStarFilter(null);
                    setPhotosOnly(false);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    starFilter === null && !photosOnly
                      ? 'bg-[var(--site-ink)] text-white'
                      : 'border border-[#dfd3c0] bg-white text-slate-700 hover:border-[var(--site-ink)]'
                  }`}
                >
                  All ({count})
                </button>
                {photoReviewCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPhotosOnly((v) => !v)}
                    style={
                      photosOnly
                        ? { backgroundColor: '#f59e0b', borderColor: '#f59e0b', color: '#ffffff' }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      photosOnly
                        ? ''
                        : 'border-[#dfd3c0] bg-white text-slate-700 hover:border-[#f59e0b]'
                    }`}
                  >
                    <PhotoIcon className="h-3.5 w-3.5" />
                    With Photos ({photoReviewCount})
                  </button>
                )}
                {starFilter !== null && (
                  <button
                    type="button"
                    onClick={() => setStarFilter(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#f59e0b] bg-[#fef3c7] px-3 py-1 text-xs font-bold text-[#92400e] hover:bg-[#fde68a]"
                  >
                    {starFilter}★ only
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <span className="text-xs font-medium text-slate-500">
                {filtered.length > 0
                  ? `Showing ${startIdx}–${endIdx} of ${filtered.length}`
                  : '0 matching reviews'}
              </span>
            </div>

            {pageItems.length > 0 ? (
              <ul
                key={`page-${safePage}-${starFilter ?? 'all'}-${photosOnly ? 'img' : 'any'}`}
                className="kv-review-page-enter space-y-3.5"
              >
                {pageItems.map(({ review, imageList }) => {
                  const hasPhotos = imageList.length > 0;
                  return (
                    <li
                      key={review.id}
                      className="kv-review-card rounded-2xl border border-[#ebe1d1] bg-[#fffefb] p-4 sm:p-5"
                    >
                      <div
                        className={
                          hasPhotos
                            ? 'flex flex-col gap-4 md:flex-row md:items-start md:gap-6'
                            : 'flex flex-col'
                        }
                      >
                        {/* Left Column (or Full Width): Reviewer Info + Stars + Review Text */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e3d7c3] bg-[var(--site-cream)] text-xs font-extrabold text-[var(--site-ink)]">
                                {buyerInitials(review.customer_name)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-bold text-slate-950">
                                    {review.customer_name}
                                  </span>
                                  {review.is_verified ? (
                                    <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                                      <CheckBadgeIcon className="mr-0.5 h-3.5 w-3.5" />
                                      {t('review.verifiedBuyer')}
                                    </span>
                                  ) : review.source ? (
                                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                      {t('review.via', { source: t(`review.source.${review.source}`) })}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 flex items-center gap-2">
                                  <RatingStars rating={review.rating} className="h-4 w-4" />
                                  <span className="sr-only">
                                    {t('review.stars', { count: review.rating })}
                                  </span>
                                  <time
                                    dateTime={review.created_at}
                                    className="text-xs text-slate-400"
                                  >
                                    {new Date(review.created_at).toLocaleDateString(dateLocale)}
                                  </time>
                                </div>
                              </div>
                            </div>
                          </div>

                          {review.review_title && (
                            <h4 className="mt-3 text-sm font-extrabold leading-snug text-slate-950 sm:text-base">
                              {review.review_title}
                            </h4>
                          )}
                          <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
                            {review.review_content}
                          </p>
                        </div>

                        {/* Right Column (Desktop) / Bottom Full-Width (Mobile): Interactive Photo Carousel */}
                        {hasPhotos && (
                          <div className="w-full shrink-0 md:w-[300px] lg:w-[340px]">
                            <ReviewPhotoCarousel
                              images={imageList}
                              reviewerName={review.customer_name}
                              onOpenLightbox={(url) => openPhotoInLightbox(review.id, url)}
                            />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-[#dfd3c0] bg-[#fffcf7] p-6 text-center text-sm text-slate-600">
                No reviews match this filter.
                <button
                  type="button"
                  onClick={() => {
                    setStarFilter(null);
                    setPhotosOnly(false);
                  }}
                  className="ml-2 font-bold text-[var(--site-primary)] underline"
                >
                  Reset filters
                </button>
              </div>
            )}

            {/* Pagination Bar — Matches Product Discussions & Q&A */}
            {totalPages > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(safePage - 1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1.5 font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] disabled:opacity-40"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                  Previous
                </button>

                <span className="font-semibold text-slate-500 sm:hidden">
                  Page {safePage} of {totalPages}
                </span>
                <div className="hidden items-center gap-1 sm:flex">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToPage(p)}
                      aria-current={p === safePage ? 'page' : undefined}
                      className={`h-8 min-w-8 rounded-full px-2.5 text-xs font-bold transition ${
                        p === safePage
                          ? 'bg-[var(--site-ink)] text-white'
                          : 'border border-[#dfd3c0] bg-white text-slate-700 hover:border-[var(--site-ink)]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(safePage + 1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1.5 font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] disabled:opacity-40"
                >
                  Next
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox Modal for Buyer Review Photos */}
      {lightboxIndex !== null && allGalleryPhotos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[#161311] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs text-white/80">
              <span className="font-semibold">
                Customer Photo {lightboxIndex + 1} / {allGalleryPhotos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close photo viewer"
                className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex min-h-[260px] flex-1 items-center justify-center bg-black p-2 sm:p-4">
              <img
                src={allGalleryPhotos[lightboxIndex].url}
                alt={allGalleryPhotos[lightboxIndex].title || 'Customer review photo'}
                className="max-h-[65dvh] max-w-full rounded-lg object-contain"
              />
              {allGalleryPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + allGalleryPhotos.length) % allGalleryPhotos.length
                      )
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/85 sm:left-4"
                  >
                    <ChevronLeftIcon className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % allGalleryPhotos.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/85 sm:right-4"
                  >
                    <ChevronRightIcon className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="border-t border-white/10 bg-[#1e1916] px-4 py-3 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <RatingStars rating={allGalleryPhotos[lightboxIndex].rating} className="h-4 w-4" />
                <span className="text-sm font-bold">
                  {allGalleryPhotos[lightboxIndex].customerName}
                </span>
                {allGalleryPhotos[lightboxIndex].isVerified && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-green-500/20 px-2 py-0.5 text-[11px] font-semibold text-green-300">
                    <CheckBadgeIcon className="h-3.5 w-3.5" />
                    Verified Buyer
                  </span>
                )}
              </div>
              {allGalleryPhotos[lightboxIndex].title && (
                <p className="mt-1 line-clamp-2 text-xs text-white/80 sm:text-sm">
                  {allGalleryPhotos[lightboxIndex].title}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function ReviewForm({
  productId,
  moderationNote,
}: {
  productId: number;
  moderationNote: string;
}) {
  const { locale, t } = usePublicI18n();
  const queryClient = useQueryClient();
  const eligibilityKey = ['review-eligibility', productId];
  const { data: eligibility, isLoading } = useQuery({
    queryKey: eligibilityKey,
    queryFn: () => ReviewService.getEligibility(productId),
    staleTime: 60_000,
    retry: false,
  });
  const { data: captcha } = useQuery({
    queryKey: ['turnstile', 'public-config'],
    queryFn: () => TurnstileService.getPublicConfig(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [token, setToken] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [showAltOrderVerify, setShowAltOrderVerify] = useState(false);
  const widgetRef = useRef<TurnstileWidgetHandle>(null);

  useEffect(() => {
    if (eligibility && !name) setName(eligibility.default_name || '');
  }, [eligibility, name]);

  if (isLoading || !eligibility) {
    return <div className="h-full min-h-[180px] animate-pulse rounded-2xl bg-slate-100" />;
  }

  if (submitted) {
    return (
      <div className="flex h-full flex-col justify-center">
        <Notice tone="success">{t('review.submitted')}</Notice>
      </div>
    );
  }
  if (!eligibility.eligible) {
    if (eligibility.reason === 'already_reviewed') {
      return (
        <div className="flex h-full flex-col justify-center">
          {eligibility.review?.status === 'approved' ? (
            <Notice tone="success">{t('review.approvedExisting')}</Notice>
          ) : (
            <Notice tone="info">{t('review.pendingExisting')}</Notice>
          )}
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-[#e3d7c3] bg-[#fffcf7] p-4 text-sm text-slate-700 sm:p-5">
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckBadgeIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--site-primary)]" />
            <div>
              <p className="font-bold text-slate-950">Verified Buyers Only</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                We didn&apos;t find a paid or shipped order for this product under your current account. To keep ratings 100% authentic, only verified buyers can write reviews.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
              <CheckBadgeIcon className="h-3.5 w-3.5 text-green-600" />
              100% Order-Verified
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
              <CameraIcon className="h-3.5 w-3.5" style={{ color: '#d97706' }} />
              Up to 5 Photos
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#e8decb] bg-white px-2.5 py-1">
              <SparklesIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
              Pre-Purchase Q&amp;A Below
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href="#discussions"
              className="kv-btn kv-btn-red kv-btn-sm inline-flex items-center justify-center"
            >
              Ask in Product Discussions ↓
            </a>
            <button
              type="button"
              onClick={() => setShowAltOrderVerify((v) => !v)}
              className="site-secondary-action inline-flex items-center justify-center px-3.5 py-2 text-xs font-bold"
            >
              {showAltOrderVerify
                ? 'Hide Order # Verification'
                : 'Ordered with another email? Verify by Order #'}
            </button>
          </div>
          {showAltOrderVerify && (
            <div className="border-t border-[#ece2d3] pt-3">
              <GuestOrderReviewFlow productId={productId} />
            </div>
          )}
        </div>

        <p className="flex items-center gap-1.5 border-t border-[#efe4d2] pt-2.5 text-xs text-slate-500">
          <ShieldCheckIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <span>{moderationNote}</span>
        </p>
      </div>
    );
  }

  const captchaEnabled = Boolean(captcha?.enabled && captcha.site_key);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (rating < 1) return setError(t('review.selectRating'));
    if (content.trim().length < 10) return setError(t('review.contentTooShort'));
    if (captchaEnabled && !token) return setError(t('review.captchaRequired'));
    setSubmitting(true);
    try {
      await ReviewService.create({
        product_id: productId,
        rating,
        customer_name: name.trim(),
        review_title: title.trim(),
        review_content: content.trim(),
        images,
        turnstile_token: token || undefined,
      });
      setSubmitted(true);
      queryClient.invalidateQueries({ queryKey: eligibilityKey });
    } catch (err) {
      setError(apiErrorMessage(err) || t('review.failed'));
      widgetRef.current?.reset();
    } finally {
      setSubmitting(false);
    }
  };

  const shown = hover || rating;
  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3.5 rounded-2xl border border-[#e3d7c3] bg-[#fffcf7] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-950">{t('review.write')}</h3>
        {eligibility.orders[0] && (
          <p className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
            <CheckBadgeIcon className="h-3.5 w-3.5" />
            {t('review.purchasedIn', { number: eligibility.orders[0].order_number })}
          </p>
        )}
      </div>
      {eligibility.review?.status === 'rejected' && (
        <Notice tone="info">{t('review.rejectedExisting')}</Notice>
      )}
      <div>
        <span className="mb-1 block text-xs font-bold text-slate-700">{t('review.rating')} *</span>
        <div
          className="flex items-center gap-1"
          role="radiogroup"
          aria-label={t('review.rating')}
          onMouseLeave={() => setHover(0)}
        >
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={rating === star}
              aria-label={t('review.stars', { count: star })}
              onClick={() => setRating(star)}
              onMouseEnter={() => setHover(star)}
              className="rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]"
            >
              {star <= shown ? (
                <StarIconSolid
                  className="kv-star-gold pointer-events-none h-7 w-7"
                  style={{ color: STAR_GOLD }}
                />
              ) : (
                <StarIcon className="pointer-events-none h-7 w-7 text-slate-300" />
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-bold text-slate-700">{t('review.name')} *</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            className="site-input w-full bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-bold text-slate-700">{t('review.title')}</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            className="site-input w-full bg-white px-3 py-2 text-sm"
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-xs font-bold text-slate-700">{t('review.content')} *</span>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          maxLength={3000}
          required
          placeholder={t('review.contentPlaceholder')}
          className="site-input w-full bg-white px-3 py-2 text-sm"
        />
      </label>

      <ReviewPhotoPicker
        images={images}
        onChange={setImages}
        uploadFile={(file) => ReviewService.uploadImage(file)}
      />

      {captchaEnabled && (
        <div>
          <TurnstileWidget
            ref={widgetRef}
            siteKey={captcha!.site_key}
            language={locale}
            onToken={setToken}
            onError={() => setCaptchaError(t('review.captchaLoadFailed'))}
          />
          {captchaError && <p className="mt-1 text-xs text-red-600">{captchaError}</p>}
        </div>
      )}
      {error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="site-primary-action px-5 py-2.5 text-sm disabled:opacity-60"
        >
          {submitting ? t('review.submitting') : t('review.submit')}
        </button>
        <span className="text-xs text-slate-500">{moderationNote}</span>
      </div>
    </form>
  );
}

function GuestOrderReviewFlow({ productId }: { productId: number }) {
  const { locale, t, href } = usePublicI18n();
  const { data: captcha } = useQuery({
    queryKey: ['turnstile', 'public-config'],
    queryFn: () => TurnstileService.getPublicConfig(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const [step, setStep] = useState<'lookup' | 'write' | 'done'>('lookup');
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [verifiedOrder, setVerifiedOrder] = useState<GuestReviewCodeResult | null>(null);
  const [code, setCode] = useState('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [captchaToken, setCaptchaToken] = useState('');
  const [hasAccount, setHasAccount] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const widgetRef = useRef<TurnstileWidgetHandle>(null);

  const captchaEnabled = Boolean(captcha?.enabled && captcha.site_key);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!orderNumber.trim() || !email.trim()) {
      setError('Please enter both your Order Number and checkout Email.');
      return;
    }
    setBusy(true);
    try {
      const res = await ReviewService.guestRequestCode({
        product_id: productId,
        order_number: orderNumber.trim(),
        email: email.trim(),
      });
      setVerifiedOrder(res);
      if (res.customer_name && !name) setName(res.customer_name);
      setStep('write');
    } catch (err) {
      setError(
        apiErrorMessage(err) || 'Could not verify order. Please check your order number and email.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGuestReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (code.trim().length < 4) return setError('Please enter the 6-digit code sent to your email.');
    if (rating < 1) return setError(t('review.selectRating'));
    if (content.trim().length < 10) return setError(t('review.contentTooShort'));
    if (captchaEnabled && !captchaToken) return setError(t('review.captchaRequired'));

    setBusy(true);
    try {
      const res = await ReviewService.guestSubmit({
        product_id: productId,
        order_number: orderNumber.trim(),
        email: email.trim(),
        code: code.trim(),
        rating,
        customer_name: name.trim(),
        review_title: title.trim(),
        review_content: content.trim(),
        images,
        turnstile_token: captchaToken || undefined,
      });
      setHasAccount(res.has_account);
      setStep('done');
    } catch (err) {
      setError(apiErrorMessage(err) || t('review.failed'));
      widgetRef.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') {
    return (
      <div className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
        <p className="font-bold">
          Thank you! Your Verified Buyer review has been submitted and is awaiting moderation.
        </p>
        {!hasAccount && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-green-200 pt-2.5 text-xs">
            <span>Want to share build photos or join the Model Engine Forum?</span>
            <Link href={href('/register')} className="font-extrabold text-[var(--site-primary)] underline">
              Create a free Kavten account →
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (step === 'lookup') {
    return (
      <form onSubmit={handleRequestCode} className="space-y-3">
        <p className="text-xs leading-relaxed text-slate-600">
          Enter the Order Number and Email from your Kavten receipt. We&apos;ll send a quick 6-digit code so your review gets the{' '}
          <strong className="text-slate-900">Verified Buyer</strong> badge — no account required.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-bold text-slate-700">Order Number *</span>
            <input
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. ORD-20261201-..."
              required
              className="site-input w-full bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-bold text-slate-700">Checkout Email *</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="site-input w-full bg-white px-3 py-2 text-sm"
            />
          </label>
        </div>
        {error && (
          <p className="text-xs font-medium text-red-600" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="site-primary-action inline-flex items-center gap-1.5 px-4 py-2 text-sm disabled:opacity-60"
        >
          <EnvelopeIcon className="h-4 w-4" />
          {busy ? 'Checking order…' : 'Send 6-Digit Verification Code'}
        </button>
      </form>
    );
  }

  const shown = hover || rating;
  return (
    <form onSubmit={handleSubmitGuestReview} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900">
        <span>
          <strong>Order #{verifiedOrder?.order_number}</strong> matched · Code sent to{' '}
          <strong>{verifiedOrder?.masked_email}</strong>
        </span>
        <button
          type="button"
          onClick={() => {
            setStep('lookup');
            setError('');
          }}
          className="font-bold text-green-800 underline"
        >
          Change order
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block font-bold text-slate-700">6-Digit Email Code *</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={10}
            required
            placeholder="123456"
            className="site-input w-full bg-white px-3 py-2 font-mono text-sm tracking-widest"
          />
        </label>
        <div>
          <span className="mb-1 block text-xs font-bold text-slate-700">{t('review.rating')} *</span>
          <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHover(star)}
                className="rounded p-0.5"
              >
                {star <= shown ? (
                  <StarIconSolid className="kv-star-gold h-7 w-7" style={{ color: STAR_GOLD }} />
                ) : (
                  <StarIcon className="h-7 w-7 text-slate-300" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block font-bold text-slate-700">{t('review.name')} *</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            className="site-input w-full bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-bold text-slate-700">{t('review.title')}</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            className="site-input w-full bg-white px-3 py-2 text-sm"
          />
        </label>
      </div>

      <label className="block text-xs">
        <span className="mb-1 block font-bold text-slate-700">{t('review.content')} *</span>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          maxLength={3000}
          required
          placeholder={t('review.contentPlaceholder')}
          className="site-input w-full bg-white px-3 py-2 text-sm"
        />
      </label>

      <ReviewPhotoPicker
        images={images}
        onChange={setImages}
        uploadFile={(file) =>
          ReviewService.uploadPublicImage(file, {
            product_id: productId,
            order_number: orderNumber.trim(),
            email: email.trim(),
          })
        }
      />

      {captchaEnabled && (
        <TurnstileWidget
          ref={widgetRef}
          siteKey={captcha!.site_key}
          language={locale}
          onToken={setCaptchaToken}
        />
      )}

      {error && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="site-primary-action px-5 py-2.5 text-sm disabled:opacity-60"
      >
        {busy ? t('review.submitting') : 'Verify & Submit Review'}
      </button>
    </form>
  );
}

function Notice({ tone, children }: { tone: 'success' | 'info'; children: React.ReactNode }) {
  const cls =
    tone === 'success'
      ? 'border-green-200 bg-green-50 text-green-800'
      : 'border-slate-200 bg-slate-50 text-slate-700';
  return <div className={`rounded-xl border p-4 text-sm ${cls}`}>{children}</div>;
}
