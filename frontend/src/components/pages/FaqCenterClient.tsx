'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
  ChevronDownIcon,
  CreditCardIcon,
  EnvelopeIcon,
  MagnifyingGlassIcon,
  PhoneIcon,
  TruckIcon,
  WrenchScrewdriverIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  FAQ_CATEGORIES,
  type CategorizedFaqEntry,
  type FaqCategoryKey,
} from '@/lib/faq-content';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

const CAT_ICON: Record<FaqCategoryKey, typeof TruckIcon> = {
  shipping: TruckIcon,
  payment: CreditCardIcon,
  returns: ArrowPathIcon,
  engines: WrenchScrewdriverIcon,
};

function FaqAccordionRow({
  item,
  index,
  open,
  onToggle,
}: {
  item: CategorizedFaqEntry;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { href } = usePublicI18n();
  const answerId = useId();
  const num = String(index + 1).padStart(2, '0');

  return (
    <div className={`transition-colors duration-200 ${open ? 'bg-[#fffcf6]' : 'bg-white'}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={answerId}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-[#fdf9f2] sm:px-6"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold transition-colors ${
              open
                ? 'bg-[var(--site-primary)] text-white'
                : 'border border-[#e4d8c4] bg-[var(--site-cream)] text-[#6d5a47]'
            }`}
          >
            {num}
          </span>
          <span
            className={`text-sm font-bold leading-snug transition-colors sm:text-[15px] ${
              open ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]'
            }`}
          >
            {item.question}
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
              <p>{item.answer}</p>
              {item.linkHref && item.linkLabel && (
                <Link
                  href={href(item.linkHref)}
                  tabIndex={open ? 0 : -1}
                  className="mt-2.5 inline-flex items-center text-xs font-extrabold text-[var(--site-primary)] hover:underline"
                >
                  {item.linkLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FaqCenterClient({ items }: { items: CategorizedFaqEntry[] }) {
  const { href } = usePublicI18n();
  const [activeCat, setActiveCat] = useState<FaqCategoryKey | 'all'>('all');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set([items[0]?.id || '']));

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (activeCat !== 'all' && item.category !== activeCat) return false;
      if (!normalizedQuery) return true;
      return (
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.answer.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [items, activeCat, normalizedQuery]);

  const grouped = useMemo(() => {
    return FAQ_CATEGORIES.map((cat) => ({
      ...cat,
      items: filtered.filter((i) => i.category === cat.key),
    })).filter((g) => g.items.length > 0);
  }, [filtered]);

  const toggleId = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <main className="min-h-screen bg-[var(--site-cream)]">
      {/* Branded Warm Help Center Hero */}
      <section className="kv-dots border-b-2 border-[var(--site-ink)] bg-gradient-to-b from-[#fffaf0] to-[var(--site-cream)]">
        <div className="mx-auto max-w-5xl px-4 py-10 text-center sm:px-6 sm:py-14 lg:px-8">
          <span className="inline-flex items-center rounded-full border border-[#dfd3c0] bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
            Kavten Help Center
          </span>
          <h1 className="kv-display mt-3 text-3xl font-extrabold text-[var(--site-ink)] sm:text-5xl">
            Frequently Asked Questions
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
            Quick, honest answers on worldwide shipping, PayPal &amp; card orders, 30-day RMA returns, warranty support, and running your model engine.
          </p>

          {/* Search Bar */}
          <div className="mx-auto mt-6 max-w-xl">
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search shipping time, tracking, PayPal, returns, nitro fuel…"
                className="w-full rounded-full border-2 border-[var(--site-ink)] bg-white py-3 pl-11 pr-10 text-sm font-medium text-[var(--site-ink)] shadow-[4px_4px_0_rgba(31,27,24,0.08)] outline-none placeholder:text-slate-400 focus:border-[var(--site-primary)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Pills (scrollable on mobile) */}
          <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
            <button
              type="button"
              onClick={() => setActiveCat('all')}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                activeCat === 'all'
                  ? 'bg-[var(--site-ink)] text-white'
                  : 'border border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
              }`}
            >
              All Topics ({items.length})
            </button>
            {FAQ_CATEGORIES.map((cat) => {
              const Icon = CAT_ICON[cat.key];
              const count = items.filter((i) => i.category === cat.key).length;
              const active = activeCat === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveCat(cat.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                    active
                      ? 'bg-[var(--site-primary)] text-white'
                      : 'border border-[#dfd3c0] bg-white text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ Groups */}
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        {grouped.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#dccfb9] bg-white p-8 text-center">
            <p className="text-base font-bold text-[var(--site-ink)]">
              No FAQ entries matched &ldquo;{query}&rdquo;.
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Try a shorter keyword or reach out directly to our support team.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCat('all');
                }}
                className="site-secondary-action px-4 py-2 text-xs font-bold"
              >
                Reset Search
              </button>
              <Link href={href('/contact')} className="kv-btn kv-btn-red kv-btn-sm">
                Ask Support Team
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map((group) => {
              const Icon = CAT_ICON[group.key];
              return (
                <section key={group.key}>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e3d7c3] bg-white text-[var(--site-primary)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="kv-display text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                        {group.label}
                      </h2>
                      <p className="text-xs text-[var(--site-muted)]">{group.description}</p>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-white shadow-[5px_5px_0_rgba(31,27,24,0.08)] divide-y divide-[#efe5d5]">
                    {group.items.map((item, idx) => (
                      <FaqAccordionRow
                        key={item.id}
                        item={item}
                        index={idx}
                        open={normalizedQuery.length > 0 || openIds.has(item.id)}
                        onToggle={() => toggleId(item.id)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Quick Policy Links + Direct Contact CTA */}
        <div className="mt-12 rounded-2xl border-2 border-[var(--site-ink)] bg-white p-6 shadow-[5px_5px_0_rgba(31,27,24,0.08)] sm:p-8">
          <div className="grid gap-6 md:grid-cols-[1.2fr_0.8fr] md:items-center">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                <ChatBubbleLeftRightIcon className="h-4 w-4" />
                Still Need Help?
              </span>
              <h2 className="kv-display mt-1 text-2xl font-extrabold text-[var(--site-ink)]">
                Talk to a real person — reply within 24 hours
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Have a question about an order, spare part compatibility, or a warranty RMA? Send us a message or ask fellow builders in the Model Engine Forum.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link href={href('/contact')} className="kv-btn kv-btn-red kv-btn-sm">
                  Contact Support
                </Link>
                <Link href="/forum" className="site-secondary-action px-4 py-2 text-xs font-bold">
                  Ask in Model Engine Forum
                </Link>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#e7dcc9] bg-[#fffaf2] p-4 text-sm">
              <a
                href="mailto:service@kavten.com"
                className="flex items-center gap-2.5 font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
              >
                <EnvelopeIcon className="h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                <span>service@kavten.com</span>
              </a>
              <a
                href="https://wa.me/8619306210855"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
              >
                <PhoneIcon className="h-5 w-5 shrink-0 text-[var(--site-primary)]" />
                <span>WhatsApp +86 193 0621 0855</span>
              </a>
              <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[#efe4d2] pt-2.5 text-xs font-semibold text-slate-600">
                <Link href={href('/shipping-policy')} className="hover:text-[var(--site-primary)] hover:underline">
                  Shipping Policy
                </Link>
                <Link href={href('/returns')} className="hover:text-[var(--site-primary)] hover:underline">
                  Returns
                </Link>
                <Link href={href('/warranty-policy')} className="hover:text-[var(--site-primary)] hover:underline">
                  Warranty
                </Link>
                <Link href={href('/track-order')} className="hover:text-[var(--site-primary)] hover:underline">
                  Track Order
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
