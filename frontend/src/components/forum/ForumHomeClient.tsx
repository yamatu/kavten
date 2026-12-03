'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChatBubbleLeftRightIcon, EyeIcon, HandThumbUpIcon, MagnifyingGlassIcon, MapPinIcon, LockClosedIcon, PlusIcon } from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { ForumAvatar, AuthorBadge, timeAgo } from '@/components/forum/ForumUI';
import { ForumService, forumTopicPath, type ForumCategory, type ForumPostPage } from '@/services/forum.service';
import { useCustomer } from '@/store/customer.store';

interface Props {
  categories: ForumCategory[];
  initial: ForumPostPage;
  activeCategory: string;
  query: string;
  sort: string;
}

export default function ForumHomeClient({ categories, initial, activeCategory, query, sort }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const { isAuthenticated } = useCustomer();
  const [data, setData] = useState(initial);
  const [search, setSearch] = useState(query);

  // Refresh client-side so "liked" flags reflect the signed-in member.
  useEffect(() => {
    if (!isAuthenticated) return;
    ForumService.posts({ category: activeCategory || undefined, q: query || undefined, sort, page: initial.page })
      .then(setData)
      .catch(() => undefined);
  }, [isAuthenticated, activeCategory, query, sort, initial.page]);

  useEffect(() => setData(initial), [initial]);

  const go = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params?.toString() || '');
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    const qs = next.toString();
    router.push(qs ? `/forum?${qs}` : '/forum');
  };

  const totalPages = Math.max(1, Math.ceil(data.total / data.page_size));
  const current = categories.find((c) => c.slug === activeCategory);

  return (
    <Layout>
      <section className="border-b-2 border-[var(--site-ink)] bg-[var(--site-cream)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-primary)]">Kavten Community</p>
            <h1 className="kv-display mt-1 text-3xl font-extrabold text-[var(--site-ink)] sm:text-4xl">{current ? current.name : 'Model Engine Forum'}</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-700">
              {current?.description || 'Share your builds, ask about Stirling, steam, nitro and gasoline model engines, and get help from other makers and the Kavten team.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(isAuthenticated ? '/forum/new' : '/login?returnUrl=/forum/new')}
            className="kv-btn kv-btn-red inline-flex items-center gap-2 self-start md:self-auto"
          >
            <PlusIcon className="h-5 w-5" /> Start a topic
          </button>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_1fr] lg:px-8">
        <aside className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Categories</h2>
          <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            <Link href="/forum" className={`shrink-0 rounded-lg border-2 px-3 py-2 text-sm font-semibold ${!activeCategory ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-[var(--site-ink)]'}`}>
              All topics
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/forum?category=${c.slug}`}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-lg border-2 px-3 py-2 text-sm font-semibold ${activeCategory === c.slug ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-[var(--site-ink)]'}`}
              >
                <span>{c.name}</span>
                <span className="text-xs opacity-70">{c.post_count}</span>
              </Link>
            ))}
          </nav>
          <div className="hidden rounded-xl border-2 border-slate-200 bg-white p-4 text-sm text-slate-600 lg:block">
            <h3 className="font-bold text-slate-900">Community guidelines</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Be respectful and stay on topic.</li>
              <li>Share photos and settings so others can help.</li>
              <li>No spam or unrelated advertising.</li>
              <li>New topics are reviewed before they appear.</li>
            </ul>
          </div>
        </aside>

        <section>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go({ q: search.trim() || undefined });
              }}
              className="relative w-full sm:max-w-sm"
            >
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search topics"
                aria-label="Search topics"
                className="w-full rounded-lg border-2 border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[var(--site-ink)] focus:outline-none"
              />
            </form>
            <div className="flex gap-1 rounded-lg border-2 border-slate-200 bg-white p-1 text-sm font-semibold">
              {[
                ['active', 'Latest activity'],
                ['new', 'Newest'],
                ['top', 'Most liked'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => go({ sort: key === 'active' ? undefined : key })}
                  className={`rounded-md px-3 py-1 ${(sort || 'active') === key ? 'bg-[var(--site-ink)] text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {data.posts.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
              <ChatBubbleLeftRightIcon className="mx-auto h-10 w-10 text-slate-400" />
              <p className="mt-3 font-semibold text-slate-800">{query ? 'No topics match your search.' : 'No topics here yet.'}</p>
              <p className="mt-1 text-sm text-slate-500">Be the first to start a discussion.</p>
            </div>
          ) : (
            <ul className="divide-y-2 divide-slate-100 overflow-hidden rounded-xl border-2 border-slate-200 bg-white">
              {data.posts.map((p) => (
                <li key={p.id} className="flex gap-3 p-4 hover:bg-slate-50 sm:gap-4">
                  <ForumAvatar author={p.author} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.is_pinned ? <MapPinIcon className="h-4 w-4 text-[var(--site-primary)]" aria-label="Pinned" /> : null}
                      {p.is_locked ? <LockClosedIcon className="h-4 w-4 text-slate-500" aria-label="Locked" /> : null}
                      <Link href={forumTopicPath(p)} className="text-base font-bold text-slate-900 hover:text-[var(--site-primary)]">
                        {p.title}
                      </Link>
                    </div>
                    {p.excerpt ? <p className="mt-1 line-clamp-2 text-sm text-slate-600">{p.excerpt}</p> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        {p.author.display_name} <AuthorBadge author={p.author} />
                      </span>
                      {p.category ? (
                        <Link href={`/forum?category=${p.category.slug}`} className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold hover:bg-slate-200">
                          {p.category.name}
                        </Link>
                      ) : null}
                      <span>{timeAgo(p.last_reply_at || p.created_at)}</span>
                    </div>
                  </div>
                  {p.cover_image ? <img src={p.cover_image} alt="" loading="lazy" className="hidden h-16 w-16 shrink-0 rounded-lg object-cover sm:block" /> : null}
                  <div className="hidden shrink-0 flex-col items-end gap-1 text-xs text-slate-500 sm:flex">
                    <span className="inline-flex items-center gap-1"><ChatBubbleLeftRightIcon className="h-4 w-4" />{p.reply_count}</span>
                    <span className={`inline-flex items-center gap-1 ${p.liked_by_me ? 'text-[var(--site-primary)]' : ''}`}><HandThumbUpIcon className="h-4 w-4" />{p.like_count}</span>
                    <span className="inline-flex items-center gap-1"><EyeIcon className="h-4 w-4" />{p.view_count}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 ? (
            <nav className="mt-5 flex items-center justify-center gap-2" aria-label="Pagination">
              <button type="button" disabled={data.page <= 1} onClick={() => go({ page: String(data.page - 1) })} className="rounded-lg border-2 border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold disabled:opacity-40">Previous</button>
              <span className="text-sm text-slate-600">Page {data.page} of {totalPages}</span>
              <button type="button" disabled={data.page >= totalPages} onClick={() => go({ page: String(data.page + 1) })} className="rounded-lg border-2 border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold disabled:opacity-40">Next</button>
            </nav>
          ) : null}
        </section>
      </div>
    </Layout>
  );
}
