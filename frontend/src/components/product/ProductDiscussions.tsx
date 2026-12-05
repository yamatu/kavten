'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  ArrowTopRightOnSquareIcon,
  ChatBubbleLeftRightIcon,
  HandThumbUpIcon,
  MagnifyingGlassIcon,
  PlayCircleIcon,
  PlusIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { AuthorBadge, ForumAvatar, ForumImagePicker, PostTypePill, timeAgo } from '@/components/forum/ForumUI';
import {
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumCategory,
  type ForumPost,
  type ForumPostType,
  type ProductDiscussionStats,
} from '@/services/forum.service';
import { saveForumComposerHandoff } from '@/lib/forum-draft-handoff';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { useCustomer } from '@/store/customer.store';
import { authUtils } from '@/lib/api';

interface ProductDiscussionsProps {
  productId: number;
  productName: string;
  productSku?: string;
  productSlug?: string;
}

const TYPE_FILTERS: Array<{ key: '' | ForumPostType; label: string }> = [
  { key: '', label: 'All' },
  { key: 'question', label: 'Questions' },
  { key: 'showcase', label: 'Showcases' },
  { key: 'guide', label: 'Guides' },
  { key: 'discussion', label: 'Discussions' },
];

const QUICK_POST_TYPES: Array<{ key: ForumPostType; label: string; placeholder: string }> = [
  {
    key: 'question',
    label: 'Help & Question',
    placeholder: 'e.g. Recommended fuel mix or break-in tip for this model?',
  },
  {
    key: 'showcase',
    label: 'Build Showcase',
    placeholder: 'e.g. First cold start & custom mount on my bench!',
  },
  {
    key: 'guide',
    label: 'Guide / Tip',
    placeholder: 'e.g. Valve clearance & carb needle baseline settings',
  },
  {
    key: 'discussion',
    label: 'Discussion',
    placeholder: 'e.g. Best cooling setup for long bench runs?',
  },
];

const PAGE_SIZE = 6;

export default function ProductDiscussions({ productId, productName, productSku, productSlug }: ProductDiscussionsProps) {
  const router = useRouter();
  const { href } = usePublicI18n();
  const { isAuthenticated, customer } = useCustomer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const loggedIn = mounted && isAuthenticated && authUtils.isCustomerAuthenticated();

  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [relatedPosts, setRelatedPosts] = useState<ForumPost[]>([]);
  const [stats, setStats] = useState<ProductDiscussionStats>({
    total: 0,
    question: 0,
    showcase: 0,
    guide: 0,
    discussion: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [activeType, setActiveType] = useState<'' | ForumPostType>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Quick composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [postType, setPostType] = useState<ForumPostType>('question');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [engineSpec, setEngineSpec] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadDiscussions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ForumService.posts({
        product_id: productId,
        post_type: activeType || undefined,
        q: searchQuery || undefined,
        page,
        page_size: PAGE_SIZE,
        include_related: !activeType && !searchQuery && page === 1,
      });
      setPosts(res.posts || []);
      setTotal(res.total || 0);
      if (res.product_stats) {
        setStats(res.product_stats);
      }
      setRelatedPosts(res.related_posts || []);
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, [productId, activeType, searchQuery, page]);

  useEffect(() => {
    void loadDiscussions();
  }, [loadDiscussions]);

  // Load forum categories lazily when the quick composer opens
  useEffect(() => {
    if (!composerOpen || categories.length > 0) return;
    ForumService.categories()
      .then((cats) => {
        setCategories(cats);
        const preferred =
          cats.find((c) => c.slug === 'help' || c.slug === 'help-troubleshooting' || c.slug === 'qa') ||
          cats.find((c) => c.slug === 'builds-showcase') ||
          cats[0];
        if (preferred) setCategoryId(preferred.id);
      })
      .catch(() => undefined);
  }, [composerOpen, categories.length]);

  // Auto-select sensible category when switching quick post format (unless user picked another manually)
  const pickDefaultCategoryForType = (nextType: ForumPostType) => {
    if (!categories.length) return;
    if (nextType === 'question') {
      const help = categories.find((c) => /help|question|troubleshoot|qa/i.test(c.slug));
      if (help) setCategoryId(help.id);
    } else if (nextType === 'showcase') {
      const show = categories.find((c) => /showcase|build/i.test(c.slug));
      if (show) setCategoryId(show.id);
    }
  };

  const handleOpenFullEditor = () => {
    const selectedCat = categories.find((c) => c.id === categoryId);
    saveForumComposerHandoff({
      title,
      postType,
      content,
      images,
      engineSpec: engineSpec.trim() || productSku || '',
      productId,
      categorySlug: selectedCat?.slug || (postType === 'question' ? 'help' : ''),
    });
    const catParam = selectedCat?.slug ? `&category=${encodeURIComponent(selectedCat.slug)}` : '';
    const target = `/forum/new?product=${productId}${catParam}&handoff=1`;
    if (!loggedIn) {
      router.push(`${href('/login')}?returnUrl=${encodeURIComponent(target)}`);
      return;
    }
    router.push(target);
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (title.trim().length < 6) {
      toast.error('Title must be at least 6 characters');
      return;
    }
    if (content.trim().length < 10) {
      toast.error('Please add a few more details (at least 10 characters)');
      return;
    }
    const chosenCatId = categoryId || categories[0]?.id || 0;
    if (!chosenCatId) {
      toast.error('Please choose a forum category');
      return;
    }
    setSubmitting(true);
    try {
      const { post, message } = await ForumService.createPost({
        category_id: chosenCatId,
        post_type: postType,
        engine_spec: engineSpec.trim() || productSku || '',
        title: title.trim(),
        content: content.trim(),
        images,
        product_id: productId,
      });
      toast.success(message || 'Discussion posted!', { duration: 5000 });
      setTitle('');
      setContent('');
      setEngineSpec('');
      setImages([]);
      setComposerOpen(false);
      if (post.status === 'approved') {
        setPage(1);
        setActiveType('');
        setSearchQuery('');
        void loadDiscussions();
      } else {
        router.push(forumTopicPath(post));
      }
    } catch {
      // API layer displays toast
    } finally {
      setSubmitting(false);
    }
  };

  const returnPath = mounted ? `${window.location.pathname}#discussions` : '/forum';
  const loginHref = `${href('/login')}?returnUrl=${encodeURIComponent(returnPath)}`;
  const registerHref = `${href('/register')}?returnUrl=${encodeURIComponent(returnPath)}`;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeQuickMeta = QUICK_POST_TYPES.find((t) => t.key === postType) || QUICK_POST_TYPES[0];
  const needsDisplayName = loggedIn && !customer?.display_name;

  return (
    <section id="discussions" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 sm:mb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">
              Product Discussions &amp; Q&amp;A
            </h2>
            <span className="rounded-full border border-[#e3d7c3] bg-[var(--site-cream)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--site-ink)]">
              {stats.total} {stats.total === 1 ? 'topic' : 'topics'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Ask pre-purchase or tuning questions, share builds &amp; tips — synced live with this model&apos;s{' '}
            <Link
              href={forumProductHubPath({ id: productId, slug: productSlug || '', sku: productSku || '' })}
              className="font-semibold text-[var(--site-primary)] hover:underline"
            >
              Forum Discussion Board →
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={forumProductHubPath({ id: productId, slug: productSlug || '', sku: productSku || '' })}
            className="inline-flex items-center gap-1 rounded-full border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] hover:bg-[var(--site-cream)]"
          >
            <span>Open Forum Board</span>
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="kv-btn kv-btn-red kv-btn-sm shrink-0"
          >
            {composerOpen ? (
              <>
                <XMarkIcon className="h-4 w-4" />
                Close Composer
              </>
            ) : (
              <>
                <PlusIcon className="h-4 w-4 stroke-[2.5]" />
                Start a Discussion
              </>
            )}
          </button>
        </div>
      </div>

      <div className="site-detail-panel overflow-hidden">
        {/* Inline Quick Composer with Seamless Handoff to Full Editor */}
        {composerOpen && (
          <div className="border-b-2 border-[#e6dac6] bg-[#fffaf2] p-4 sm:p-6">
            {!loggedIn ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-950">Join the discussion</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Anyone can ask questions or share build tips — sign in or create a free Kavten account to post.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={loginHref} className="kv-btn kv-btn-red kv-btn-sm">
                    Sign in
                  </Link>
                  <Link href={registerHref} className="site-secondary-action px-4 py-2 text-sm">
                    Create free account
                  </Link>
                </div>
              </div>
            ) : needsDisplayName ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-950">Choose your community display name</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Set a display name and avatar once so fellow makers recognize your posts.
                  </p>
                </div>
                <Link
                  href={`/account/community?returnUrl=${encodeURIComponent(returnPath)}`}
                  className="kv-btn kv-btn-red kv-btn-sm shrink-0"
                >
                  Set display name
                </Link>
              </div>
            ) : (
              <form onSubmit={handleQuickSubmit} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[var(--site-ink)]">
                      Quick Discussion about <span className="text-[var(--site-primary)]">{productName}</span>
                    </h3>
                    <p className="text-xs text-[var(--site-muted)]">
                      Need headings, checklists, or YouTube video embeds? Click &ldquo;Open Full Editor&rdquo; anytime — everything you typed carries over automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenFullEditor}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--site-ink)] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[var(--site-ink)] transition hover:bg-[var(--site-yellow)]"
                  >
                    <span>Open Full Editor</span>
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Format + Category */}
                <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_POST_TYPES.map((opt) => {
                      const active = postType === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setPostType(opt.key);
                            pickDefaultCategoryForType(opt.key);
                          }}
                          className={`rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
                            active
                              ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white'
                              : 'border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {categories.length > 0 && (
                    <select
                      aria-label="Forum Category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(Number(e.target.value))}
                      className="rounded-xl border-2 border-[#dfd3c0] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    required
                    placeholder={activeQuickMeta.placeholder}
                    className="w-full rounded-xl border-2 border-[#dfd3c0] bg-white px-3.5 py-2.5 text-sm font-medium text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none"
                  />
                  <input
                    value={engineSpec}
                    onChange={(e) => setEngineSpec(e.target.value)}
                    maxLength={120}
                    placeholder="Setup note (optional)"
                    className="w-full rounded-xl border-2 border-[#dfd3c0] bg-white px-3.5 py-2.5 text-sm text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none"
                  />
                </div>

                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={4}
                  maxLength={10000}
                  required
                  placeholder="Describe your question, tuning settings, or build experience..."
                  className="w-full rounded-xl border-2 border-[#dfd3c0] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none"
                />

                <div className="rounded-xl border border-[#ece2d3] bg-white p-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--site-ink)]">Attach photos (optional)</span>
                    <span className="text-[11px] text-[var(--site-muted)]">Up to 4 in quick mode</span>
                  </div>
                  <ForumImagePicker images={images} onChange={setImages} max={4} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenFullEditor}
                    className="text-xs font-bold text-[var(--site-primary)] hover:underline"
                  >
                    Switch to Full Rich Editor (keeps your draft) →
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="rounded-full border border-[#dfd3c0] bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:border-slate-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="kv-btn kv-btn-red kv-btn-sm disabled:opacity-50"
                    >
                      {submitting ? 'Posting…' : 'Post Discussion'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Filter + Search Bar */}
        {(stats.total > 0 || activeType || searchQuery) && (
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-[#fdfaf4] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5">
              {TYPE_FILTERS.map((f) => {
                const countVal = f.key === '' ? stats.total : stats[f.key];
                const selected = activeType === f.key;
                return (
                  <button
                    key={f.key || 'all'}
                    type="button"
                    onClick={() => {
                      setActiveType(f.key);
                      setPage(1);
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                      selected
                        ? 'border-[var(--site-primary)] bg-[var(--site-primary)] text-white'
                        : 'border-[#e3d7c3] bg-white text-[var(--site-muted)] hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]'
                    }`}
                  >
                    {f.label}
                    {countVal > 0 ? <span className="ml-1 opacity-80">({countVal})</span> : null}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearchQuery(searchInput.trim());
                setPage(1);
              }}
              className="relative flex items-center"
            >
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value.trim() && searchQuery) {
                    setSearchQuery('');
                    setPage(1);
                  }
                }}
                placeholder="Search this product's topics..."
                className="w-full rounded-full border border-[#dfd3c0] bg-white py-1.5 pl-9 pr-3 text-xs text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none sm:w-56"
              />
            </form>
          </div>
        )}

        {/* Thread List */}
        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : posts.length > 0 ? (
            <>
              <ul className="divide-y divide-[#efe5d4]">
                {posts.map((p) => (
                  <li key={p.id} className="group flex gap-3 py-4 first:pt-0 last:pb-0">
                    <ForumAvatar author={p.author} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PostTypePill type={p.post_type} />
                        <Link
                          href={forumTopicPath(p)}
                          className="text-sm font-extrabold text-[var(--site-ink)] transition group-hover:text-[var(--site-primary)] sm:text-base"
                        >
                          {p.title}
                        </Link>
                      </div>
                      {p.excerpt ? (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{p.excerpt}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--site-muted)]">
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--site-ink)]">
                          {p.author.display_name} <AuthorBadge author={p.author} />
                        </span>
                        <span>{timeAgo(p.last_reply_at || p.created_at)}</span>
                        <span className="inline-flex items-center gap-1">
                          <ChatBubbleLeftRightIcon className="h-3.5 w-3.5" />
                          {p.reply_count} {p.reply_count === 1 ? 'reply' : 'replies'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <HandThumbUpIcon className="h-3.5 w-3.5" />
                          {p.like_count}
                        </span>
                      </div>
                    </div>
                    {p.cover_image ? (
                      <Link
                        href={forumTopicPath(p)}
                        className="relative hidden h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-[#e3d7c3] bg-slate-100 sm:block"
                      >
                        <img
                          src={p.cover_image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        {p.has_video ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <PlayCircleIcon className="h-6 w-6 text-white drop-shadow" />
                          </span>
                        ) : null}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1.5 font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="font-semibold text-slate-500">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1.5 font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[#dccfb9] bg-[#fffcf7] p-4 sm:flex-row sm:items-center sm:p-5">
                <div>
                  <p className="text-sm font-extrabold text-[var(--site-ink)]">
                    {activeType || searchQuery
                      ? 'No discussions match this filter yet.'
                      : 'No discussions for this model yet — start the conversation!'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                    Ask about fuel, ignition, sizing, or share your assembly &amp; run notes with fellow builders.
                  </p>
                </div>
                {activeType || searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveType('');
                      setSearchInput('');
                      setSearchQuery('');
                      setPage(1);
                    }}
                    className="site-secondary-action shrink-0 px-4 py-2 text-xs"
                  >
                    Reset filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="kv-btn kv-btn-red kv-btn-sm shrink-0"
                  >
                    Ask a Question
                  </button>
                )}
              </div>

              {relatedPosts.length > 0 && !activeType && !searchQuery && (
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                      <SparklesIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                      Related Community Topics
                    </span>
                    <Link href="/forum" className="text-xs font-bold text-[var(--site-primary)] hover:underline">
                      Browse full forum →
                    </Link>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {relatedPosts.map((rp) => (
                      <Link
                        key={rp.id}
                        href={forumTopicPath(rp)}
                        className="group flex flex-col justify-between rounded-xl border border-[#e6dac6] bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-[var(--site-ink)]"
                      >
                        <div>
                          <div className="mb-1.5 flex items-center gap-1.5">
                            <PostTypePill type={rp.post_type} />
                          </div>
                          <p className="line-clamp-2 text-sm font-bold text-[var(--site-ink)] group-hover:text-[var(--site-primary)]">
                            {rp.title}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-[var(--site-muted)]">
                          <span className="truncate">{rp.author.display_name}</span>
                          <span className="shrink-0">{rp.reply_count} replies</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
