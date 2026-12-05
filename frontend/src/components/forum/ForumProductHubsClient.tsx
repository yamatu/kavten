'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChatBubbleLeftRightIcon,
  CubeIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { PostTypePill, timeAgo } from '@/components/forum/ForumUI';
import {
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumProductHubPage,
} from '@/services/forum.service';
import { formatCurrency, getProductImageUrl } from '@/lib/utils';

interface Props {
  initial: ForumProductHubPage;
  initialQuery: string;
  initialScope: 'active' | 'all';
  initialSort: 'active' | 'topics' | 'name';
}

const SORT_OPTIONS: Array<{ key: 'active' | 'topics' | 'name'; label: string }> = [
  { key: 'active', label: 'Recently Active' },
  { key: 'topics', label: 'Most Discussed' },
  { key: 'name', label: 'A–Z' },
];

export default function ForumProductHubsClient({
  initial,
  initialQuery,
  initialScope,
  initialSort,
}: Props) {
  const [data, setData] = useState<ForumProductHubPage>(initial);
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery);
  const [scope, setScope] = useState<'active' | 'all'>(initialScope);
  const [sort, setSort] = useState<'active' | 'topics' | 'name'>(initialSort);
  const [fetching, setFetching] = useState(false);
  const reqSeqRef = useRef(0);
  const didMountRef = useRef(false);

  const loadHubs = useCallback(
    async (
      next: { q: string; scope: 'active' | 'all'; sort: 'active' | 'topics' | 'name'; page: number },
      syncUrl: boolean
    ) => {
      const seq = ++reqSeqRef.current;
      setFetching(true);
      if (syncUrl && typeof window !== 'undefined') {
        const sp = new URLSearchParams();
        if (next.q) sp.set('q', next.q);
        if (next.scope === 'all') sp.set('scope', 'all');
        if (next.sort !== 'active') sp.set('sort', next.sort);
        if (next.page > 1) sp.set('page', String(next.page));
        const qs = sp.toString();
        window.history.replaceState(null, '', qs ? `/forum/products?${qs}` : '/forum/products');
      }
      try {
        const res = await ForumService.productHubs({
          q: next.q || undefined,
          // When searching, always search the full catalog so any model can be found & opened.
          only_active: next.q ? false : next.scope === 'active',
          sort: next.sort,
          page: next.page,
          page_size: 24,
        });
        if (seq === reqSeqRef.current) setData(res);
      } catch {
        // keep previous results on transient network error
      } finally {
        if (seq === reqSeqRef.current) setFetching(false);
      }
    },
    []
  );

  // Live debounced search as the user types.
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const trimmed = queryInput.trim();
    if (trimmed === q) return;
    const timer = window.setTimeout(() => {
      setQ(trimmed);
      void loadHubs({ q: trimmed, scope, sort, page: 1 }, true);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [queryInput, q, scope, sort, loadHubs]);

  const applyFilter = useCallback(
    (patch: Partial<{ q: string; scope: 'active' | 'all'; sort: 'active' | 'topics' | 'name'; page: number }>) => {
      const next = {
        q: patch.q !== undefined ? patch.q : q,
        scope: patch.scope !== undefined ? patch.scope : scope,
        sort: patch.sort !== undefined ? patch.sort : sort,
        page: patch.page !== undefined ? patch.page : 1,
      };
      setQ(next.q);
      setQueryInput(next.q);
      setScope(next.scope);
      setSort(next.sort);
      void loadHubs(next, true);
    },
    [q, scope, sort, loadHubs]
  );

  const totalPages = Math.max(1, Math.ceil(data.total / (data.page_size || 24)));

  return (
    <Layout>
      <div className="mx-auto max-w-7xl px-4 pb-12 pt-5 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="mb-3 flex items-center gap-2 text-xs font-bold text-[var(--site-muted)]">
          <Link href="/forum" className="inline-flex items-center gap-1 transition hover:text-[var(--site-primary)]">
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Model Engine Forum</span>
          </Link>
          <span>/</span>
          <span className="text-[var(--site-ink)]">Product Discussions</span>
        </nav>

        {/* Hero Header */}
        <section className="relative overflow-hidden rounded-2xl border border-[#e3d7c3] bg-gradient-to-r from-[#fffaf0] via-white to-[#fcf3e2] px-5 py-5 shadow-[0_6px_22px_rgba(31,27,24,0.05)] sm:px-6 sm:py-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e5c878] bg-[#fff4cf] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7a4b00]">
                  <CubeIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                  Dedicated Model Boards
                </span>
                <span className="text-xs font-semibold text-[var(--site-muted)]">
                  {data.active_hub_count} active {data.active_hub_count === 1 ? 'model' : 'models'} ·{' '}
                  {data.total_product_topics} linked {data.total_product_topics === 1 ? 'topic' : 'topics'}
                </span>
              </div>
              <h1 className="kv-display mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-3xl">
                Product Discussions
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--site-muted)] sm:text-sm">
                Every Kavten engine and kit has its own dedicated board. Topics linked to a model anywhere in the
                community — or posted from a product page — automatically gather here.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link
                href="/forum"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd2be] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:bg-[var(--site-cream)]"
              >
                All Forum Topics
              </Link>
              <Link
                href="/forum/new"
                className="group inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-[0_3px_0_var(--site-ink)] transition hover:-translate-y-0.5 hover:bg-[#b5141a]"
              >
                <PlusIcon className="h-4 w-4 stroke-[2.6]" />
                <span>Start a Topic</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Controls Bar: Search + Scope + Sort */}
        <section className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilter({ q: queryInput.trim(), page: 1 });
            }}
            className="flex w-full max-w-xl items-center rounded-full border-2 border-[var(--site-ink)] bg-white p-1 pl-3.5 shadow-[3px_3px_0_rgba(31,27,24,0.1)] focus-within:border-[var(--site-primary)]"
          >
            <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-[var(--site-primary)]" />
            <input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any engine, kit, brand, or SKU..."
              aria-label="Search product discussion boards"
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1 text-sm font-medium text-[var(--site-ink)] placeholder:text-slate-400 focus:outline-none"
            />
            {queryInput ? (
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
              Find Model
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope toggle */}
            <div className="inline-flex rounded-full border border-[#e3d7c3] bg-white p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => applyFilter({ scope: 'active', q: '', page: 1 })}
                className={`rounded-full px-3 py-1.5 transition ${
                  !q && scope === 'active'
                    ? 'bg-[var(--site-ink)] text-white'
                    : 'text-[var(--site-muted)] hover:text-[var(--site-ink)]'
                }`}
              >
                Active Boards ({data.active_hub_count})
              </button>
              <button
                type="button"
                onClick={() => applyFilter({ scope: 'all', page: 1 })}
                className={`rounded-full px-3 py-1.5 transition ${
                  q || scope === 'all'
                    ? 'bg-[var(--site-ink)] text-white'
                    : 'text-[var(--site-muted)] hover:text-[var(--site-ink)]'
                }`}
              >
                All Models
              </button>
            </div>

            {/* Sort pills */}
            <div className="inline-flex rounded-full border border-[#e3d7c3] bg-white p-0.5 text-xs font-bold">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => applyFilter({ sort: opt.key, page: 1 })}
                  className={`rounded-full px-3 py-1.5 transition ${
                    sort === opt.key
                      ? 'bg-[var(--site-primary)] text-white'
                      : 'text-[var(--site-muted)] hover:text-[var(--site-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Product Hub Grid */}
        <section className={`mt-5 transition-opacity duration-200 ${fetching ? 'opacity-60' : 'opacity-100'}`}>
          {data.products.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#dccfb9] bg-white/95 p-10 text-center">
              <CubeIcon className="mx-auto h-10 w-10 text-[#b4a48d]" />
              <p className="mt-3 text-base font-extrabold text-[var(--site-ink)]">
                {q
                  ? `No models found for "${q}"`
                  : scope === 'active'
                  ? 'No product boards have topics yet.'
                  : 'No models available right now.'}
              </p>
              <p className="mt-1 text-sm text-[var(--site-muted)]">
                {q
                  ? 'Try another keyword, brand name, or SKU.'
                  : 'Browse all catalog models to open any engine board and start the first discussion.'}
              </p>
              {!q && scope === 'active' ? (
                <button
                  type="button"
                  onClick={() => applyFilter({ scope: 'all', page: 1 })}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-yellow)] px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:-translate-y-0.5"
                >
                  <SparklesIcon className="h-4 w-4" />
                  <span>Browse All Engine Models</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.products.map((hub) => {
                const boardHref = forumProductHubPath(hub);
                const imgSrc = hub.image_url
                  ? getProductImageUrl([hub.image_url], '/images/default-product.svg')
                  : '/images/default-product.svg';
                return (
                  <article
                    key={hub.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#e3d7c3] bg-white p-4 shadow-[0_6px_18px_rgba(31,27,24,0.04)] transition hover:-translate-y-0.5 hover:border-[var(--site-ink)] hover:shadow-[0_10px_24px_rgba(31,27,24,0.08)]"
                  >
                    <div>
                      <div className="flex items-start gap-3.5">
                        <Link
                          href={boardHref}
                          className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#e8decb] bg-[#fbf7f0]"
                        >
                          <img
                            src={imgSrc}
                            alt={hub.name}
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                          />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {hub.brand ? (
                              <span className="rounded bg-[var(--site-cream)] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7a4b00]">
                                {hub.brand}
                              </span>
                            ) : null}
                            {hub.category_name ? (
                              <span className="truncate text-[11px] font-semibold text-[var(--site-muted)]">
                                {hub.category_name}
                              </span>
                            ) : null}
                          </div>
                          <Link
                            href={boardHref}
                            className="mt-1 line-clamp-2 block text-sm font-extrabold leading-snug text-[var(--site-ink)] transition group-hover:text-[var(--site-primary)]"
                          >
                            {hub.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[var(--site-muted)]">
                            {hub.price > 0 ? (
                              <span className="font-extrabold text-[var(--site-ink)]">{formatCurrency(hub.price)}</span>
                            ) : null}
                            {hub.sku ? <span className="truncate">SKU: {hub.sku}</span> : null}
                          </div>
                        </div>
                      </div>

                      {/* Latest Topic Preview */}
                      {hub.latest_post ? (
                        <div className="mt-3.5 rounded-xl border border-[#efe5d4] bg-[#fffaf2] px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                            <span>Latest topic</span>
                            <time dateTime={hub.last_activity_at || hub.latest_post.created_at}>
                              {timeAgo(hub.last_activity_at || hub.latest_post.created_at)}
                            </time>
                          </div>
                          <Link
                            href={forumTopicPath(hub.latest_post)}
                            className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                          >
                            <PostTypePill type={hub.latest_post.post_type} />
                            <span className="truncate">{hub.latest_post.title}</span>
                          </Link>
                        </div>
                      ) : (
                        <div className="mt-3.5 rounded-xl border border-dashed border-[#e5d9c5] bg-[#fdfbf7] px-3 py-2.5 text-xs text-[var(--site-muted)]">
                          No discussions yet — open this board to ask the first question or share your build.
                        </div>
                      )}
                    </div>

                    {/* Card Footer */}
                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#f2e9da] pt-3">
                      <div className="flex items-center gap-2.5 text-xs font-bold text-[var(--site-muted)]">
                        <span className="inline-flex items-center gap-1 text-[var(--site-ink)]">
                          <ChatBubbleLeftRightIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                          {hub.topic_count} {hub.topic_count === 1 ? 'topic' : 'topics'}
                        </span>
                        {hub.reply_count > 0 ? <span>· {hub.reply_count} replies</span> : null}
                      </div>
                      <Link
                        href={boardHref}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)] transition group-hover:translate-x-0.5"
                      >
                        <span>{hub.topic_count > 0 ? 'Open board' : 'Start first topic'}</span>
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 ? (
            <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Pagination">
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
