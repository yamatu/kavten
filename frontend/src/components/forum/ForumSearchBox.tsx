'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChatBubbleLeftRightIcon,
  CubeIcon,
  HandThumbUpIcon,
  MagnifyingGlassIcon,
  PlayCircleIcon,
  TagIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { PostTypePill } from '@/components/forum/ForumUI';
import { ForumService, forumProductHubPath, forumTopicPath, type ForumSuggestResult } from '@/services/forum.service';
import { getProductImageUrl } from '@/lib/utils';

interface ForumSearchBoxProps {
  value: string;
  category?: string;
  onSearch: (nextQuery: string) => void;
  onSelectCategory?: (slug: string) => void;
}

export default function ForumSearchBox({ value, category, onSearch, onSelectCategory }: ForumSearchBoxProps) {
  const [input, setInput] = useState(value);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ForumSuggestResult | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setInput(value), [value]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = input.trim();
    if (!open || !q) {
      setResult(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      ForumService.suggest({ q, category: category || undefined })
        .then((res) => { if (alive) setResult(res); })
        .catch(() => { if (alive) setResult(null); })
        .finally(() => { if (alive) setLoading(false); });
    }, 200);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [input, category, open]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    onSearch(input.trim());
  };

  const clear = () => {
    setInput('');
    setResult(null);
    setOpen(false);
    onSearch('');
  };

  const trimmed = input.trim();

  return (
    <div ref={boxRef} className="relative w-full flex-1">
      <form
        onSubmit={submit}
        className="flex items-center rounded-full border-2 border-[var(--site-ink)] bg-white p-1 pl-3.5 shadow-[3px_3px_0_rgba(31,27,24,0.12)] transition focus-within:border-[var(--site-primary)] focus-within:shadow-[3px_3px_0_rgba(204,24,30,0.2)]"
      >
        <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-[var(--site-primary)]" aria-hidden="true" />
        <input
          value={input}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setInput(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          placeholder="Search engines, carbs, builds, specs..."
          aria-label="Search forum topics"
          className="min-w-0 flex-1 bg-transparent px-2.5 py-1 text-sm font-medium text-[var(--site-ink)] placeholder:text-slate-400 focus:outline-none"
        />
        {input ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="mr-1 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[var(--site-ink)]"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        ) : null}
        <button
          type="submit"
          className="shrink-0 rounded-full bg-[var(--site-primary)] px-4 py-1.5 text-xs font-extrabold tracking-wide text-white transition hover:bg-[#b11419]"
        >
          Search
        </button>
      </form>
      {open && trimmed ? (
        <div
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-white shadow-[0_14px_30px_rgba(31,27,24,0.16)]"
        >
          {loading ? (
            <div className="flex items-center gap-2 px-4 py-3 text-xs font-semibold text-[var(--site-muted)]">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-200 border-t-[var(--site-primary)]" />
              Searching forum...
            </div>
          ) : (
            <>
              {result?.categories && result.categories.length > 0 ? (
                <div className="border-b border-[#efe5d4] bg-[var(--site-cream)]/60 px-3.5 py-2.5">
                  <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                    Categories
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onSelectCategory?.(c.slug);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#dfd2be] bg-white px-2.5 py-1 text-xs font-bold text-[var(--site-ink)] transition hover:border-[var(--site-primary)] hover:text-[var(--site-primary)]"
                      >
                        <TagIcon className="h-3 w-3 text-[var(--site-primary)]" />
                        <span>{c.name}</span>
                        <span className="text-[10px] text-[var(--site-muted)]">{c.post_count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {result?.products && result.products.length > 0 ? (
                <div className="border-b border-[#efe5d4] bg-[#fffaf0]/80 px-3.5 py-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-muted)]">
                      <CubeIcon className="h-3 w-3 text-[var(--site-primary)]" />
                      <span>Product Discussion Boards</span>
                    </p>
                    <Link
                      href={`/forum/products?q=${encodeURIComponent(trimmed)}`}
                      onClick={() => setOpen(false)}
                      className="text-[10px] font-extrabold text-[var(--site-primary)] hover:underline"
                    >
                      All models →
                    </Link>
                  </div>
                  <div className="space-y-1">
                    {result.products.map((prod) => {
                      const img = prod.image_url
                        ? getProductImageUrl([prod.image_url], '/images/default-product.svg')
                        : '/images/default-product.svg';
                      return (
                        <Link
                          key={prod.id}
                          href={forumProductHubPath(prod)}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl border border-transparent bg-white/90 px-2.5 py-1.5 transition hover:border-[var(--site-ink)]"
                        >
                          <img src={img} alt="" className="h-8 w-8 shrink-0 rounded-lg border border-[#e6dac6] object-cover" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-extrabold text-[var(--site-ink)]">{prod.name}</p>
                            <p className="truncate text-[10px] font-semibold text-[var(--site-muted)]">
                              {prod.sku ? `SKU: ${prod.sku} · ` : ''}
                              {prod.topic_count > 0
                                ? `${prod.topic_count} ${prod.topic_count === 1 ? 'topic' : 'topics'}`
                                : 'Open product board'}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--site-cream)] px-2 py-0.5 text-[10px] font-extrabold text-[#7a4b00]">
                            Board →
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {result?.topics && result.topics.length > 0 ? (
                <ul className="max-h-72 divide-y divide-[#f3ece0] overflow-y-auto">
                  {result.topics.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={forumTopicPath(t)}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-[var(--site-cream)]/70"
                      >
                        {t.cover_image ? (
                          <div className="relative h-10 w-12 shrink-0 overflow-hidden rounded-lg border border-[#e6dac6] bg-slate-100">
                            <img src={t.cover_image} alt="" className="h-full w-full object-cover" />
                            {t.has_video ? (
                              <PlayCircleIcon className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow" />
                            ) : null}
                          </div>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[var(--site-ink)]">{t.title}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--site-muted)]">
                            <PostTypePill type={t.post_type} />
                            {t.category_name ? <span>{t.category_name}</span> : null}
                            {t.engine_spec ? <span className="truncate font-semibold text-slate-600">· {t.engine_spec}</span> : null}
                          </div>
                        </div>
                        <div className="hidden shrink-0 items-center gap-2 text-[11px] font-semibold text-[var(--site-muted)] sm:flex">
                          <span className="inline-flex items-center gap-0.5"><ChatBubbleLeftRightIcon className="h-3.5 w-3.5" />{t.reply_count}</span>
                          <span className="inline-flex items-center gap-0.5"><HandThumbUpIcon className="h-3.5 w-3.5" />{t.like_count}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-3 text-xs text-[var(--site-muted)]">
                  No direct title matches yet — press Enter to search full topic text.
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSearch(trimmed);
                }}
                className="flex w-full items-center justify-between border-t border-[#efe5d4] bg-[#fbf7f0] px-4 py-2 text-left text-xs font-extrabold text-[var(--site-primary)] transition hover:bg-[var(--site-cream)]"
              >
                <span className="truncate">Search all topics for &ldquo;{trimmed}&rdquo;</span>
                <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
