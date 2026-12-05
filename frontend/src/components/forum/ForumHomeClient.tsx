'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRightIcon,
  ChatBubbleLeftRightIcon,
  CubeIcon,
  EyeIcon,
  HandThumbUpIcon,
  LockClosedIcon,
  MapPinIcon,
  PlayCircleIcon,
  PlusIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { AuthorBadge, ForumAvatar, PostTypePill, timeAgo } from '@/components/forum/ForumUI';
import ForumGuidelinesModal, {
  hasAcknowledgedGuidelines,
  markGuidelinesAcknowledged,
} from '@/components/forum/ForumGuidelinesModal';
import ForumSearchBox from '@/components/forum/ForumSearchBox';
import ForumSortTabs from '@/components/forum/ForumSortTabs';
import {
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumCategory,
  type ForumPostPage,
  type ForumProductHubPage,
  type ForumPublicConfig,
} from '@/services/forum.service';
import { getProductImageUrl } from '@/lib/utils';
import { useCustomer } from '@/store/customer.store';

interface Props {
  categories: ForumCategory[];
  initial: ForumPostPage;
  initialConfig?: ForumPublicConfig;
  initialProductHubs?: ForumProductHubPage;
  activeCategory: string;
  activePostType?: string;
  query: string;
  sort: string;
}

const POST_TYPE_FILTERS: Array<{ key: string; label: string }> = [
  { key: '', label: 'All formats' },
  { key: 'showcase', label: 'Build Showcase' },
  { key: 'question', label: 'Help & Questions' },
  { key: 'guide', label: 'Guides' },
];

export default function ForumHomeClient({
  categories,
  initial,
  initialConfig,
  initialProductHubs,
  activeCategory,
  activePostType = '',
  query,
  sort,
}: Props) {
  const router = useRouter();
  const { isAuthenticated } = useCustomer();
  const [data, setData] = useState(initial);
  const [cat, setCat] = useState(activeCategory);
  const [postType, setPostType] = useState(activePostType);
  const [q, setQ] = useState(query);
  const [activeSort, setActiveSort] = useState(sort || 'active');
  const [fetching, setFetching] = useState(false);
  const reqSeqRef = useRef(0);
  const [forumConfig, setForumConfig] = useState<ForumPublicConfig | null>(initialConfig ?? null);
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);
  const [guidelinesFirstVisit, setGuidelinesFirstVisit] = useState(false);

  const loadPosts = useCallback(
    async (next: { category: string; postType: string; q: string; sort: string; page: number }, syncUrl: boolean) => {
      const seq = ++reqSeqRef.current;
      setFetching(true);
      if (syncUrl && typeof window !== 'undefined') {
        const sp = new URLSearchParams();
        if (next.category) sp.set('category', next.category);
        if (next.postType) sp.set('type', next.postType);
        if (next.q) sp.set('q', next.q);
        if (next.sort && next.sort !== 'active') sp.set('sort', next.sort);
        if (next.page > 1) sp.set('page', String(next.page));
        const qs = sp.toString();
        window.history.replaceState(null, '', qs ? `/forum?${qs}` : '/forum');
      }
      try {
        const res = await ForumService.posts({
          category: next.category || undefined,
          post_type: next.postType || undefined,
          q: next.q || undefined,
          sort: next.sort === 'active' ? undefined : next.sort,
          page: next.page,
          page_size: 20,
        });
        if (seq === reqSeqRef.current) setData(res);
      } catch {
        // Keep current list on transient network error
      } finally {
        if (seq === reqSeqRef.current) setFetching(false);
      }
    },
    []
  );

  // Refresh client-side when signed in so "liked" flags reflect the member.
  useEffect(() => {
    if (!isAuthenticated) return;
    loadPosts({ category: cat, postType, q, sort: activeSort, page: data.page }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const applyFilter = useCallback(
    (patch: Partial<{ category: string; postType: string; q: string; sort: string; page: number }>) => {
      const next = {
        category: patch.category !== undefined ? patch.category : cat,
        postType: patch.postType !== undefined ? patch.postType : postType,
        q: patch.q !== undefined ? patch.q : q,
        sort: patch.sort !== undefined ? patch.sort : activeSort,
        page: patch.page !== undefined ? patch.page : 1,
      };
      setCat(next.category);
      setPostType(next.postType);
      setQ(next.q);
      setActiveSort(next.sort);
      loadPosts(next, true);
    },
    [cat, postType, q, activeSort, loadPosts]
  );

  useEffect(() => {
    if (forumConfig) return;
    ForumService.config()
      .then(setForumConfig)
      .catch(() => undefined);
  }, [forumConfig]);

  useEffect(() => {
    if (!forumConfig || !forumConfig.require_guidelines_ack) return;
    const version = forumConfig.guidelines_version || 1;
    if (!hasAcknowledgedGuidelines(version)) {
      setGuidelinesFirstVisit(true);
      setGuidelinesOpen(true);
    }
  }, [forumConfig]);

  const handleAcceptGuidelines = useCallback(() => {
    if (forumConfig) {
      markGuidelinesAcknowledged(forumConfig.guidelines_version || 1);
    }
    setGuidelinesFirstVisit(false);
    setGuidelinesOpen(false);
  }, [forumConfig]);

  const handleCloseGuidelines = useCallback(() => {
    setGuidelinesOpen(false);
  }, []);

  const totalPages = Math.max(1, Math.ceil(data.total / data.page_size));
  const current = categories.find((c) => c.slug === cat);
  const newTopicUrl = cat ? `/forum/new?category=${encodeURIComponent(cat)}` : '/forum/new';

  return (
    <Layout>
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        <section className="relative overflow-hidden rounded-2xl border border-[#e3d7c3] bg-gradient-to-r from-[#fffaf0] via-white to-[#fcf3e2] px-5 py-4 shadow-[0_6px_22px_rgba(31,27,24,0.05)] sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e5c878] bg-[#fff4cf] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7a4b00]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--site-primary)]" />
                  Kavten Community
                </span>
                <span className="text-xs font-semibold text-[var(--site-muted)]">
                  {data.total} {data.total === 1 ? 'topic' : 'topics'}
                  {current ? ` in ${current.name}` : ' across all workshops'}
                </span>
              </div>
              <h1 className="kv-display mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-3xl">
                {current ? current.name : 'Model Engine Forum'}
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--site-muted)] sm:text-sm">
                {current?.description ||
                  'Showcase working builds, troubleshoot Stirling, steam, nitro & gas engines, and share videos with fellow makers.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link
                href="/forum/products"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:bg-[var(--site-cream)]"
              >
                <CubeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                <span>Product Discussions</span>
                {initialProductHubs && initialProductHubs.active_hub_count > 0 ? (
                  <span className="rounded-full bg-[var(--site-cream)] px-1.5 py-0.5 text-[10px] font-extrabold text-[#7a4b00]">
                    {initialProductHubs.active_hub_count}
                  </span>
                ) : null}
              </Link>
              {forumConfig ? (
                <button
                  type="button"
                  onClick={() => {
                    setGuidelinesFirstVisit(false);
                    setGuidelinesOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:bg-[var(--site-cream)]"
                >
                  <ShieldCheckIcon className="h-4 w-4 text-[var(--site-primary)]" />
                  <span>Guidelines</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  router.push(
                    isAuthenticated ? newTopicUrl : `/login?returnUrl=${encodeURIComponent(newTopicUrl)}`
                  )
                }
                className="group inline-flex items-center gap-2 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_var(--site-ink)] transition duration-150 hover:-translate-y-0.5 hover:bg-[#b5141a] hover:shadow-[0_6px_0_var(--site-ink)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--site-ink)]"
              >
                <PlusIcon className="h-4 w-4 stroke-[2.6] transition-transform duration-200 group-hover:rotate-90" />
                <span>Start a topic</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[252px_1fr] lg:px-8">
        <aside className="space-y-2.5">
          <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">Categories</h2>
          <nav className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:overflow-visible">
            <Link
              href="/forum"
              onClick={(e) => {
                e.preventDefault();
                applyFilter({ category: '' });
              }}
              className={`shrink-0 rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition duration-150 ${
                !cat
                  ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white shadow-[2px_2px_0_rgba(31,27,24,0.16)]'
                  : 'border-[#e4d8c5] bg-white text-[var(--site-ink)] hover:-translate-y-0.5 hover:border-[var(--site-ink)]'
              }`}
            >
              All topics
            </Link>
            {categories.map((c) => {
              const active = cat === c.slug;
              return (
                <Link
                  key={c.id}
                  href={`/forum?category=${c.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    applyFilter({ category: c.slug });
                  }}
                  className={`flex shrink-0 items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition duration-150 ${
                    active
                      ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white shadow-[2px_2px_0_rgba(31,27,24,0.16)]'
                      : 'border-[#e4d8c5] bg-white text-[var(--site-ink)] hover:-translate-y-0.5 hover:border-[var(--site-ink)]'
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      active ? 'bg-white/15 text-white' : 'bg-[var(--site-cream)] text-[var(--site-muted)]'
                    }`}
                  >
                    {c.post_count}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Dedicated Product Discussion Boards */}
          <div className="pt-2">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                <CubeIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                <span>Product Discussions</span>
              </h2>
              <Link
                href="/forum/products"
                className="text-[11px] font-extrabold text-[var(--site-primary)] hover:underline"
              >
                View all →
              </Link>
            </div>
            <div className="rounded-2xl border border-[#e3d7c3] bg-white p-2.5 shadow-[0_4px_14px_rgba(31,27,24,0.03)]">
              <Link
                href="/forum/products"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#efe2cc] bg-[#fffaf0] px-3 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] hover:text-[var(--site-primary)]"
              >
                <span className="truncate">Browse by Engine Model</span>
                <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 text-[var(--site-primary)]" />
              </Link>
              {initialProductHubs && initialProductHubs.products.length > 0 ? (
                <ul className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
                  {initialProductHubs.products.slice(0, 6).map((hub) => {
                    const thumb = hub.image_url
                      ? getProductImageUrl([hub.image_url], '/images/default-product.svg')
                      : '/images/default-product.svg';
                    return (
                      <li key={hub.id} className="w-52 shrink-0 lg:w-auto">
                        <Link
                          href={forumProductHubPath(hub)}
                          className="group flex items-center gap-2.5 rounded-xl border border-[#f1e7d5] px-2 py-1.5 transition hover:border-[var(--site-ink)] hover:bg-[#fffaf2] lg:border-transparent"
                        >
                          <img
                            src={thumb}
                            alt=""
                            className="h-8 w-8 shrink-0 rounded-lg border border-[#e8decb] bg-[#fbf7f0] object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                              {hub.name}
                            </p>
                            <p className="text-[10px] font-semibold text-[var(--site-muted)]">
                              {hub.topic_count} {hub.topic_count === 1 ? 'topic' : 'topics'}
                              {hub.reply_count > 0 ? ` · ${hub.reply_count} replies` : ''}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 px-1.5 pb-1 text-[11px] leading-relaxed text-[var(--site-muted)]">
                  Link a Kavten product when posting and it automatically creates a dedicated board for that model.
                </p>
              )}
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          <div className="mb-3.5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <ForumSearchBox
              value={q}
              category={cat}
              onSearch={(nextQ) => applyFilter({ q: nextQ })}
              onSelectCategory={(slug) => applyFilter({ category: slug, q: '' })}
            />
            <ForumSortTabs
              value={activeSort}
              loading={fetching}
              onChange={(nextSort) => applyFilter({ sort: nextSort })}
            />
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {POST_TYPE_FILTERS.map((f) => {
                const selected = postType === f.key;
                return (
                  <button
                    key={f.key || 'all'}
                    type="button"
                    onClick={() => applyFilter({ postType: f.key })}
                    className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                      selected
                        ? 'border-[var(--site-primary)] bg-[var(--site-primary)] text-white'
                        : 'border-[#e3d7c3] bg-white text-[var(--site-muted)] hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            {q || cat || postType ? (
              <button
                type="button"
                onClick={() => applyFilter({ category: '', postType: '', q: '' })}
                className="text-xs font-bold text-[var(--site-primary)] hover:underline"
              >
                Reset filters
              </button>
            ) : null}
          </div>

          <div className={`transition-opacity duration-200 ${fetching ? 'opacity-60' : 'opacity-100'}`}>
            {data.posts.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#dccfb9] bg-white/95 p-10 text-center">
                <ChatBubbleLeftRightIcon className="mx-auto h-10 w-10 text-[#b4a48d]" />
                <p className="mt-3 font-extrabold text-[var(--site-ink)]">
                  {q || postType ? 'No topics match your current filter.' : 'No topics here yet.'}
                </p>
                <p className="mt-1 text-sm text-[var(--site-muted)]">
                  {q || postType ? 'Try another keyword or reset filters.' : 'Be the first to share a build or ask a question.'}
                </p>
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
                      {p.product ? (
                        <div className="mt-1.5">
                          <Link
                            href={forumProductHubPath(p.product)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#e3d7c3] bg-[#fffaf0] px-2.5 py-1 text-[11px] font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] hover:text-[var(--site-primary)]"
                          >
                            <CubeIcon className="h-3.5 w-3.5 shrink-0 text-[var(--site-primary)]" />
                            <span className="truncate">{p.product.name}</span>
                          </Link>
                        </div>
                      ) : null}
                      {p.excerpt ? <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{p.excerpt}</p> : null}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--site-muted)]">
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--site-ink)]">
                          {p.author.display_name} <AuthorBadge author={p.author} />
                        </span>
                        {p.category ? (
                          <button
                            type="button"
                            onClick={() => applyFilter({ category: p.category!.slug })}
                            className="rounded-full border border-[#e6dac6] bg-[#faf5ec] px-2.5 py-0.5 font-bold text-[var(--site-ink)] transition hover:border-[var(--site-ink)]"
                          >
                            {p.category.name}
                          </button>
                        ) : null}
                        <span>{timeAgo(p.last_reply_at || p.created_at)}</span>
                      </div>
                    </div>
                    {p.cover_image ? (
                      <Link
                        href={forumTopicPath(p)}
                        className="relative hidden h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-[#e3d7c3] bg-slate-100 sm:block"
                      >
                        <img
                          src={p.cover_image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        {p.has_video ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <PlayCircleIcon className="h-8 w-8 text-white drop-shadow" />
                          </span>
                        ) : null}
                      </Link>
                    ) : null}
                    <div className="hidden shrink-0 flex-col items-end justify-center gap-1.5 text-xs font-bold text-[var(--site-muted)] sm:flex">
                      <span className="inline-flex items-center gap-1"><ChatBubbleLeftRightIcon className="h-4 w-4" />{p.reply_count}</span>
                      <span className={`inline-flex items-center gap-1 ${p.liked_by_me ? 'text-[var(--site-primary)]' : ''}`}><HandThumbUpIcon className="h-4 w-4" />{p.like_count}</span>
                      <span className="inline-flex items-center gap-1"><EyeIcon className="h-4 w-4" />{p.view_count}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {totalPages > 1 ? (
            <nav className="mt-5 flex items-center justify-center gap-2" aria-label="Pagination">
              <button
                type="button"
                disabled={data.page <= 1 || fetching}
                onClick={() => applyFilter({ page: data.page - 1 })}
                className="rounded-full border-2 border-[#e3d7c3] bg-white px-4 py-1.5 text-xs font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-2 text-xs font-bold text-[var(--site-muted)]">
                Page {data.page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={data.page >= totalPages || fetching}
                onClick={() => applyFilter({ page: data.page + 1 })}
                className="rounded-full border-2 border-[#e3d7c3] bg-white px-4 py-1.5 text-xs font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] disabled:opacity-40"
              >
                Next
              </button>
            </nav>
          ) : null}
        </section>
      </div>
      {forumConfig ? (
        <ForumGuidelinesModal
          open={guidelinesOpen}
          config={forumConfig}
          isFirstVisit={guidelinesFirstVisit}
          onAccept={handleAcceptGuidelines}
          onClose={handleCloseGuidelines}
        />
      ) : null}
    </Layout>
  );
}
