'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  CheckBadgeIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  SparklesIcon,
  StarIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import type { AxiosError } from 'axios';
import Layout from '@/components/layout/Layout';
import { ReviewService, type ReviewInviteInfo, type ReviewInviteItem } from '@/services/review.service';
import { TurnstileService } from '@/services/turnstile.service';
import TurnstileWidget, { type TurnstileWidgetHandle } from '@/components/common/TurnstileWidget';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { RatingStars, ReviewPhotoPicker } from '@/components/product/ProductReviews';
import { getProductImageUrl } from '@/lib/utils';

function apiErrorMessage(error: unknown): string {
  const axiosError = error as AxiosError<{ message?: string }>;
  return axiosError?.response?.data?.message || (error instanceof Error ? error.message : 'Something went wrong');
}

export default function ReviewInviteClient() {
  const searchParams = useSearchParams();
  const token = (searchParams?.get('token') || '').trim();
  const { href } = usePublicI18n();

  const [invite, setInvite] = useState<ReviewInviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submittedAny, setSubmittedAny] = useState(false);

  const { data: captcha } = useQuery({
    queryKey: ['turnstile', 'public-config'],
    queryFn: () => TurnstileService.getPublicConfig(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setLoadError('Missing review link token. Please open the full link from your Kavten review invitation email.');
      return;
    }
    setLoading(true);
    setLoadError('');
    ReviewService.getInvite(token)
      .then((info) => setInvite(info))
      .catch((err) => setLoadError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [token]);

  const markItemReviewed = (productId: number, rating: number) => {
    setSubmittedAny(true);
    setInvite((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.product_id === productId
            ? { ...item, already_reviewed: true, review_status: 'pending', existing_rating: rating }
            : item
        ),
      };
    });
  };

  const reviewedCount = invite ? invite.items.filter((i) => i.already_reviewed).length : 0;
  const totalCount = invite ? invite.items.length : 0;

  return (
    <Layout>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {loading ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : loadError || !invite ? (
          <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-white p-6 text-center shadow-[0_6px_20px_rgba(31,27,24,0.06)] sm:p-10">
            <ExclamationCircleIcon className="mx-auto h-12 w-12 text-[var(--site-primary)]" />
            <h1 className="kv-display mt-3 text-2xl font-extrabold text-[var(--site-ink)]">
              Review Link Unavailable
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{loadError}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href={href('/products')} className="kv-btn kv-btn-red kv-btn-sm">
                Browse Products
              </Link>
              <Link href="/forum" className="site-secondary-action px-4 py-2 text-sm">
                Visit Model Engine Forum
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="rounded-2xl border-2 border-[var(--site-ink)] bg-gradient-to-r from-[#fffaf0] via-white to-[#fcf3e2] p-5 shadow-[0_6px_20px_rgba(31,27,24,0.05)] sm:p-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-0.5 text-xs font-extrabold text-green-800">
                  <CheckBadgeIcon className="h-4 w-4" />
                  Verified Buyer Link
                </span>
                <span className="text-xs font-bold text-[var(--site-muted)]">
                  Order #{invite.order_number}
                </span>
              </div>
              <h1 className="kv-display mt-2 text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl">
                How is your Kavten build going{invite.customer_name ? `, ${invite.customer_name}` : ''}?
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                No login required — your order ({invite.masked_email}) is already verified. Share honest feedback for each item below.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
                <span>
                  Progress: <strong className="text-slate-900">{reviewedCount} / {totalCount}</strong> reviewed
                </span>
                <span>
                  Link valid until {new Date(invite.expires_at).toLocaleDateString()}
                </span>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-4">
              {invite.items.map((item) => (
                <InviteItemCard
                  key={item.product_id}
                  token={token}
                  item={item}
                  defaultName={invite.customer_name}
                  captchaEnabled={Boolean(captcha?.enabled && captcha.site_key)}
                  captchaSiteKey={captcha?.site_key || ''}
                  onSubmitted={(rating) => markItemReviewed(item.product_id, rating)}
                />
              ))}
            </div>

            {/* Community CTA after reviewing */}
            {(submittedAny || reviewedCount > 0) && (
              <div className="rounded-2xl border-2 border-[#e3d7c3] bg-[#fffaf2] p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                      <SparklesIcon className="h-4 w-4" />
                      Kavten Builders Community
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-[var(--site-ink)]">
                      {invite.has_account
                        ? 'Share your cold-start video in the Forum!'
                        : 'Want to share build photos & tuning tips?'}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {invite.has_account
                        ? 'Show off your finished engine or get carb & ignition tips from fellow builders.'
                        : 'Create a free Kavten community account anytime to post in the Model Engine Forum and track future orders.'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!invite.has_account ? (
                      <Link href={href('/register')} className="kv-btn kv-btn-red kv-btn-sm">
                        Create Free Account
                      </Link>
                    ) : null}
                    <Link href="/forum" className="site-secondary-action px-4 py-2 text-sm">
                      Explore Forum
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}

function InviteItemCard({
  token,
  item,
  defaultName,
  captchaEnabled,
  captchaSiteKey,
  onSubmitted,
}: {
  token: string;
  item: ReviewInviteItem;
  defaultName: string;
  captchaEnabled: boolean;
  captchaSiteKey: string;
  onSubmitted: (rating: number) => void;
}) {
  const { locale, href } = usePublicI18n();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState(defaultName || '');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [captchaToken, setCaptchaToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const widgetRef = useRef<TurnstileWidgetHandle>(null);

  const productHref = item.slug ? href(`/products/${item.slug}`) : href('/products');
  const thumb = getProductImageUrl(item.image_url ? [item.image_url] : [], '/images/default-product.svg');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (rating < 1) return setError('Please select a star rating.');
    if (!name.trim()) return setError('Please enter your display name.');
    if (content.trim().length < 10) return setError('Review must be at least 10 characters.');
    if (captchaEnabled && !captchaToken) return setError('Please complete the human verification check.');

    setSubmitting(true);
    try {
      await ReviewService.submitInvite(token, {
        product_id: item.product_id,
        rating,
        customer_name: name.trim(),
        review_title: title.trim(),
        review_content: content.trim(),
        images,
        turnstile_token: captchaToken || undefined,
      });
      onSubmitted(rating);
    } catch (err) {
      setError(apiErrorMessage(err));
      widgetRef.current?.reset();
    } finally {
      setSubmitting(false);
    }
  };

  const shown = hover || rating;

  return (
    <div className="rounded-2xl border-2 border-[#e4d8c5] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-4">
        <Link href={productHref} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <img src={thumb} alt={item.name} className="h-full w-full object-cover" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={productHref} className="text-base font-extrabold text-[var(--site-ink)] hover:text-[var(--site-primary)]">
            {item.name}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {item.sku ? <span>SKU: {item.sku}</span> : null}
            {item.variant_name ? (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                {item.variant_name}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {item.already_reviewed ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircleIcon className="h-5 w-5 text-green-600" />
            <span>
              Verified review submitted
              {item.review_status === 'approved' ? ' & published!' : ' — awaiting moderation.'}
            </span>
          </div>
          {item.existing_rating ? <RatingStars rating={item.existing_rating} /> : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div>
            <span className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Your Rating *
            </span>
            <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHover(star)}
                  aria-label={`${star} stars`}
                  className="rounded p-0.5"
                >
                  {star <= shown ? (
                    <StarIconSolid className="kv-star-gold h-7 w-7" style={{ color: '#f59e0b' }} />
                  ) : (
                    <StarIcon className="h-7 w-7 text-slate-300" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-bold text-slate-700">Display Name *</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
                className="site-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-bold text-slate-700">Headline (optional)</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="e.g. Runs smooth right out of the box"
                className="site-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block text-sm">
            <span className="mb-1 block text-xs font-bold text-slate-700">Your Review *</span>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              maxLength={3000}
              required
              placeholder="How was machining quality, packaging, assembly, or first startup?"
              className="site-input w-full px-3 py-2 text-sm"
            />
          </label>

          <ReviewPhotoPicker
            images={images}
            onChange={setImages}
            uploadFile={(file) => ReviewService.uploadPublicImage(file, { invite_token: token })}
          />

          {captchaEnabled && captchaSiteKey ? (
            <TurnstileWidget
              ref={widgetRef}
              siteKey={captchaSiteKey}
              language={locale}
              onToken={setCaptchaToken}
            />
          ) : null}

          {error ? (
            <p className="text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="site-primary-action px-5 py-2.5 text-sm disabled:opacity-60"
          >
            {submitting ? 'Submitting…' : 'Submit Verified Review'}
          </button>
        </form>
      )}
    </div>
  );
}
