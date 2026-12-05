'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  CubeIcon,
  EyeIcon,
  HandThumbUpIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PlayCircleIcon,
  PlusIcon,
  QuestionMarkCircleIcon,
  SparklesIcon,
  StarIcon,
  WrenchScrewdriverIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolidIcon } from '@heroicons/react/24/solid';
import Layout from '@/components/layout/Layout';
import { AuthorBadge, ForumAvatar, PostTypePill, timeAgo } from '@/components/forum/ForumUI';
import ForumSortTabs from '@/components/forum/ForumSortTabs';
import {
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumPostPage,
  type ForumProductHub,
} from '@/services/forum.service';
import { formatCurrency, getProductImageUrl } from '@/lib/utils';
import { useCustomer } from '@/store/customer.store';

interface Props {
  product: ForumProductHub;
  initial: ForumPostPage;
  activePostType: string;
  query: string;
  sort: string;
}

const POST_TYPE_FILTERS: Array<{ key: string; label: string }> = [
  { key: '', label: 'All topics' },
  { key: 'question', label: 'Help & Questions' },
  { key: 'showcase', label: 'Build Showcase' },
  { key: 'guide', label: 'Guides' },
  { key: 'discussion', label: 'Discussion' },
];

export default function ForumProductBoardClient({
  product,
  initial,
  activePostType,
  query,
  sort,
}: Props) {
  const router = useRouter();
  const { isAuthenticated } = useCustomer();
  const [data, setData] = useState<ForumPostPage>(initial);
  const [postType, setPostType] = useState(activePostType);
  const [searchInput, setSearchInput] = useState(query);
  const [q, setQ] = useState(query);
  const [activeSort, setActiveSort] = useState(sort || 'active');
  const [fetching, setFetching] = useState(false);
  const reqSeqRef = useRef(0);

  const boardBasePath = forumProductHubPath(product);
  const storeProductPath = `/products/${encodeURIComponent(product.slug || product.sku || String(product.id))}`;
  const productImage = product.image_url
    ? getProductImageUrl([product.image_url], '/images/default-product.svg')
    : '/images/default-product.svg';

  const loadPosts = useCallback(
    async (next: { postType: string; q: string; sort: string; page: number }, syncUrl: boolean) => {
      const seq = ++reqSeqRef.current;
      setFetching(true);
      if (syncUrl && typeof window !== 'undefined') {
        const sp = new URLSearchParams();
        if (next.postType) sp.set('type', next.postType);
        if (next.q) sp.set('q', next.q);
        if (next.sort && next.sort !== 'active') sp.set('sort', next.sort);
        if (next.page > 1) sp.set('page', String(next.page));
        const qs = sp.toString();
        window.history.replaceState(null, '', qs ? `${boardBasePath}?${qs}` : boardBasePath);
      }
      try {
        const res = await ForumService.posts({
          product_id: product.id,
          post_type: next.postType || undefined,
          q: next.q || undefined,
          sort: next.sort === 'active' ? undefined : next.sort,
          page: next.page,
          page_size: 20,
          include_related: true,
        });
        if (seq === reqSeqRef.current) setData(res);
      } catch {
        // Keep current list on transient error
      } finally {
        if (seq === reqSeqRef.current) setFetching(false);
      }
    },
    [boardBasePath, product.id]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadPosts({ postType, q, sort: activeSort, page: data.page }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const applyFilter = useCallback(
    (patch: Partial<{ postType: string; q: string; sort: string; page: number }>) => {
      const next = {
        postType: patch.postType !== undefined ? patch.postType : postType,
        q: patch.q !== undefined ? patch.q : q,
        sort: patch.sort !== undefined ? patch.sort : activeSort,
        page: patch.page !== undefined ? patch.page : 1,
      };
      setPostType(next.postType);
      setQ(next.q);
      setSearchInput(next.q);
      setActiveSort(next.sort);
      void loadPosts(next, true);
    },
    [postType, q, activeSort, loadPosts]
  );

  const startTopicUrl = (type?: string) => {
    const sp = new URLSearchParams();
    sp.set('product', String(product.id));
    if (type) sp.set('type', type);
    return `/forum/new?${sp.toString()}`;
  };

  const handleStartTopic = (type?: string) => {
    const target = startTopicUrl(type);
    router.push(isAuthenticated ? target : `/login?returnUrl=${encodeURIComponent(target)}`);
  };

  const stats = data.product_stats;
  const totalTopics = stats?.total ?? product.topic_count ?? data.total;
  const totalPages = Math.max(1, Math.ceil(data.total / (data.page_size || 20)));

  return (
    <Layout>
      <div className="mx-auto max-w-6xl px-4 pb-12 pt-5 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--site-muted)]">
          <Link href="/forum" className="inline-flex items-center gap-1 transition hover:text-[var(--site-primary)]">
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Model Engine Forum</span>
          </Link>
          <span>/</span>
          <Link href="/forum/products" className="transition hover:text-[var(--site-primary)]">
            Product Discussions
          </Link>
          <span>/</span>
          <span className="truncate text-[var(--site-ink)]">{product.name}</span>
        </nav>

        {/* Product Hub Header Card */}
        <section className="overflow-hidden rounded-2xl border-2 border-[#e3d7c3] bg-gradient-to-r from-[#fffaf0] via-white to-[#fcf3e2] p-5 shadow-[0_8px_24px_rgba(31,27,24,0.06)] sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <Link
                href={storeProductPath}
                className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-[#e6dac6] bg-white shadow-sm sm:h-24 sm:w-24"
              >
                <img src={productImage} alt={product.name} className="h-full w-full object-cover" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e5c878] bg-[#fff4cf] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7a4b00]">
                    <CubeIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                    Product Discussion Board
                  </span>
                  {product.brand ? (
                    <span className="rounded-full bg-[var(--site-cream)] px-2.5 py-0.5 text-[11px] font-extrabold text-[#614a35]">
                      {product.brand}
                    </span>
                  ) : null}
                  {product.category_name ? (
                    <span className="text-xs font-semibold text-[var(--site-muted)]">{product.category_name}</span>
                  ) : null}
                </div>

                <h1 className="kv-display mt-1.5 text-xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-2xl">
                  {product.name}
                </h1>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold text-[var(--site-muted)]">
                  {product.price > 0 ? (
                    <span className="text-sm font-extrabold text-[var(--site-primary)]">
                      {formatCurrency(product.price)}
                    </span>
                  ) : null}
                  {product.sku ? <span>SKU: {product.sku}</span> : null}
                  <span className="inline-flex items-center gap-1 text-[var(--site-ink)]">
                    <ChatBubbleLeftRightIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                    {totalTopics} {totalTopics === 1 ? 'topic' : 'topics'}
                  </span>
                  {product.reply_count > 0 ? <span>{product.reply_count} replies</span> : null}
                  {product.review_count && product.review_count > 0 ? (
                    <Link
                      href={`${storeProductPath}#reviews`}
                      className="inline-flex items-center gap-1 text-[var(--site-ink)] transition hover:text-[var(--site-primary)]"
                    >
                      <StarSolidIcon className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {(product.average_rating || 0).toFixed(1)} ({product.review_count} verified{' '}
                        {product.review_count === 1 ? 'review' : 'reviews'})
                      </span>
                    </Link>
                  ) : (
                    <Link
                      href={`${storeProductPath}#reviews`}
                      className="inline-flex items-center gap-1 text-[var(--site-muted)] transition hover:text-[var(--site-primary)]"
                    >
                      <StarIcon className="h-3.5 w-3.5" />
                      <span>Verified reviews</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5 md:flex-col md:items-stretch lg:flex-row lg:items-center">
              <Link
                href={storeProductPath}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#dfd2be] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:bg-[var(--site-cream)]"
              >
                <span>View Product Page</span>
                <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => handleStartTopic()}
                className="group inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_var(--site-ink)] transition duration-150 hover:-translate-y-0.5 hover:bg-[#b5141a] hover:shadow-[0_6px_0_var(--site-ink)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--site-ink)]"
              >
                <PlusIcon className="h-4 w-4 stroke-[2.6] transition-transform duration-200 group-hover:rotate-90" />
                <span>Start a topic</span>
              </button>
            </div>
          </div>
        </section>

        {/* Search + Sort Row */}
        <section className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilter({ q: searchInput.trim(), page: 1 });
            }}
            className="flex flex-1 items-center rounded-full border-2 border-[var(--site-ink)] bg-white p-1 pl-3.5 shadow-[3px_3px_0_rgba(31,27,24,0.1)] focus-within:border-[var(--site-primary)]"
          >
            <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-[var(--site-primary)]" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search discussions for ${product.name}...`}
              aria-label="Search topics in this product board"
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1 text-sm font-medium text-[var(--site-ink)] placeholder:text-slate-400 focus:outline-none"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => applyFilter({ q: '', page: 1 })}
                aria-label="Clear search"
                className="mr-1 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-[var(--site-ink)]"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="submit"
              className="shrink-0 rounded-full bg-[var(--site-primary)] px-4 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#b11419]"
            >
              Search
            </button>
          </form>

          <ForumSortTabs
            value={activeSort}
            loading={fetching}
            onChange={(nextSort) => applyFilter({ sort: nextSort, page: 1 })}
          />
        </section>

        {/* Post Type Filter Pills */}
        <section className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {POST_TYPE_FILTERS.map((f) => {
              const selected = postType === f.key;
              const count =
                f.key === ''
                  ? stats?.total
                  : stats
                  ? stats[f.key as keyof typeof stats]
                  : undefined;
              return (
                <button
                  key={f.key || 'all'}
                  type="button"
                  onClick={() => applyFilter({ postType: f.key, page: 1 })}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                    selected
                      ? 'border-[var(--site-primary)] bg-[var(--site-primary)] text-white'
                      : 'border-[#e3d7c3] bg-white text-[var(--site-muted)] hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]'
                  }`}
                >
                  <span>{f.label}</span>
                  {typeof count === 'number' ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        selected ? 'bg-white/20 text-white' : 'bg-[var(--site-cream)] text-[var(--site-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {q || postType ? (
            <button
              type="button"
              onClick={() => applyFilter({ postType: '', q: '', page: 1 })}
              className="text-xs font-bold text-[var(--site-primary)] hover:underline"
            >
              Reset filters
            </button>
          ) : null}
        </section>

        {/* Topic List */}
        <section className={`mt-4 transition-opacity duration-200 ${fetching ? 'opacity-60' : 'opacity-100'}`}>
          {data.posts.length === 0 ? (
            <div className="space-y-6">
              <div className="rounded-2xl border-2 border-dashed border-[#dccfb9] bg-white/95 p-8 text-center sm:p-10">
                <ChatBubbleLeftRightIcon className="mx-auto h-10 w-10 text-[#b4a48d]" />
                <p className="mt-3 text-base font-extrabold text-[var(--site-ink)]">
                  {q || postType
                    ? 'No discussions match your current filter.'
                    : `Start the first discussion for ${product.name}`}
                </p>
                <p className="mx-auto mt-1 max-w-xl text-sm text-[var(--site-muted)]">
                  {q || postType
                    ? 'Try clearing your search or switching formats.'
                    : 'Ask about tuning, fuel ratios, or assembly steps — or show off your running build. Your topic will appear both here and on the product page.'}
                </p>
                {!q && !postType ? (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleStartTopic('question')}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:bg-[var(--site-yellow)]"
                    >
                      <QuestionMarkCircleIcon className="h-4 w-4 text-[var(--site-primary)]" />
                      <span>Ask a Question</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartTopic('showcase')}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:bg-[var(--site-yellow)]"
                    >
                      <SparklesIcon className="h-4 w-4 text-[var(--site-primary)]" />
                      <span>Share a Build Showcase</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartTopic('guide')}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:bg-[var(--site-yellow)]"
                    >
                      <BookOpenIcon className="h-4 w-4 text-[var(--site-primary)]" />
                      <span>Post a Setup Guide</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Related community discussions fallback */}
              {data.related_posts && data.related_posts.length > 0 ? (
                <div className="rounded-2xl border border-[#e3d7c3] bg-white p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
                      Related Engine Discussions from the Community
                    </h2>
                    <Link href="/forum" className="text-xs font-bold text-[var(--site-primary)] hover:underline">
                      Explore all topics →
                    </Link>
                  </div>
                  <ul className="divide-y divide-[#f2e9da]">
                    {data.related_posts.map((rp) => (
                      <li key={rp.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <PostTypePill type={rp.post_type} />
                            <Link
                              href={forumTopicPath(rp)}
                              className="text-sm font-extrabold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                            >
                              {rp.title}
                            </Link>
                          </div>
                          {rp.excerpt ? (
                            <p className="mt-1 line-clamp-1 text-xs text-[var(--site-muted)]">{rp.excerpt}</p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-xs font-semibold text-[var(--site-muted)]">
                          <span>{rp.reply_count} replies</span>
                          <span>·</span>
                          <time dateTime={rp.created_at}>{timeAgo(rp.created_at)}</time>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-[#efe5d4] overflow-hidden rounded-2xl border border-[#e3d7c3] bg-white shadow-[0_6px_18px_rgba(31,27,24,0.04)]">
              {data.posts.map((p) => (
                <li key={p.id} className="group flex gap-3.5 p-4 transition hover:bg-[#fffaf2] sm:gap-4 sm:px-5">
                  <ForumAvatar author={p.author} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.is_pinned ? <MapPinIcon className="h-4 w-4 text-[var(--site-primary)]" aria-label="Pinned" /> : null}
                      {p.is_locked ? <LockClosedIcon className="h-4 w-4 text-slate-500" aria-label="Locked" /> : null}
                      <PostTypePill type={p.post_type} />
                      <Link
                        href={forumTopicPath(p)}
                        className="text-base font-extrabold text-[var(--site-ink)] transition group-hover:text-[var(--site-primary)]"
                      >
                        {p.title}
                      </Link>
                    </div>
                    {p.engine_spec ? (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-[var(--site-cream)] px-2 py-0.5 text-[11px] font-bold text-[#614a35]">
                        <WrenchScrewdriverIcon className="h-3 w-3 shrink-0 text-[var(--site-primary)]" />
                        <span className="truncate">{p.engine_spec}</span>
                      </p>
                    ) : null}
                    {p.excerpt ? (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--site-muted)]">{p.excerpt}</p>
                    ) : null}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--site-muted)]">
                      <span className="font-bold text-[var(--site-ink)]">{p.author.display_name}</span>
                      <AuthorBadge author={p.author} />
                      {p.category ? (
                        <Link
                          href={`/forum?category=${p.category.slug}`}
                          className="rounded-full bg-[var(--site-cream)] px-2 py-0.5 text-[11px] font-bold text-[#614a35] hover:bg-[#efe1c9]"
                        >
                          {p.category.name}
                        </Link>
                      ) : null}
                      <time dateTime={p.created_at}>{timeAgo(p.created_at)}</time>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <ChatBubbleLeftRightIcon className="h-3.5 w-3.5" />
                        {p.reply_count}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <HandThumbUpIcon className="h-3.5 w-3.5" />
                        {p.like_count}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <EyeIcon className="h-3.5 w-3.5" />
                        {p.view_count}
                      </span>
                    </div>
                  </div>
                  {p.cover_image ? (
                    <Link
                      href={forumTopicPath(p)}
                      className="relative hidden h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#e6dac6] bg-slate-100 sm:block"
                    >
                      <img src={p.cover_image} alt="" className="h-full w-full object-cover" />
                      {p.has_video ? (
                        <PlayCircleIcon className="absolute inset-0 m-auto h-7 w-7 text-white drop-shadow" />
                      ) : null}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 ? (
            <nav className="mt-5 flex items-center justify-center gap-2" aria-label="Pagination">
              {data.page > 1 ? (
                <button
                  type="button"
                  onClick={() => applyFilter({ page: data.page - 1 })}
                  className="rounded-xl border-2 border-[#dfd2be] bg-white px-4 py-1.5 text-sm font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)]"
                >
                  Previous
                </button>
              ) : null}
              <span className="px-2 text-sm font-semibold text-[var(--site-muted)]">
                Page {data.page} of {totalPages}
              </span>
              {data.page < totalPages ? (
                <button
                  type="button"
                  onClick={() => applyFilter({ page: data.page + 1 })}
                  className="rounded-xl border-2 border-[#dfd2be] bg-white px-4 py-1.5 text-sm font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)]"
                >
                  Next
                </button>
              ) : null}
            </nav>
          ) : null}
        </section>
      </div>
    </Layout>
  );
}
