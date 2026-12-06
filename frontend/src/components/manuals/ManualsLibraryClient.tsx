'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BoltIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  WrenchScrewdriverIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { ManualProductRef, ProductManualSummary } from '@/types';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import { brandToSlug } from '@/lib/brands';
import { formatCurrency } from '@/lib/utils';

interface ManualsLibraryClientProps {
  initialManuals: ProductManualSummary[];
  initialQuery?: string;
}

interface ModelGroupCard {
  groupKey: string;
  modelCode: string;
  brand: string;
  fuelType: string;
  primarySummary: string;
  keySpecs: Record<string, string>;
  manuals: ProductManualSummary[];
  products: ManualProductRef[];
  sortOrder: number;
}

const POPULAR_MODELS = [
  'FS-V800WGPC',
  'LS-52',
  'GS-V8 PRO',
  'L6-210',
  'DM119',
  'HM-01',
  'V12-180',
  'ST-NF2',
  'Trent 900',
  'Hoglet',
  'RS-L200',
  'Wiring',
];

const DOC_TYPE_OPTIONS = [
  { id: 'all', label: 'All Docs' },
  { id: 'manual', label: 'Operating Manuals' },
  { id: 'wiring', label: 'Wiring Diagrams' },
  { id: 'base', label: 'Starter Bases' },
  { id: 'vehicle', label: 'RC Vehicle Kits' },
];

const FUEL_TYPE_OPTIONS = [
  { id: 'all', label: 'All Power Types' },
  { id: 'gasoline', label: 'Gasoline (CDI)' },
  { id: 'nitro', label: 'Nitro / Methanol' },
  { id: 'rotary', label: 'Wankel Rotary' },
  { id: 'electric', label: 'Electric Metal / Jet' },
  { id: 'steam', label: 'Live Steam & Boilers' },
  { id: 'stirling', label: 'Stirling / Vacuum' },
  { id: 'accessory', label: 'Bases & RC Kits' },
];

const LANG_OPTIONS = [
  { id: 'ALL', label: 'All Languages' },
  { id: 'EN', label: 'English (EN)' },
  { id: 'CN', label: '中文 (CN)' },
  { id: 'DE', label: 'Deutsch (DE)' },
  { id: 'ES', label: 'Español (ES)' },
  { id: 'JP', label: '日本語 (JP)' },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function fuelBadge(fuelType: string): { label: string; cls: string } {
  switch (fuelType) {
    case 'gasoline':
      return { label: 'Gasoline · CDI', cls: 'bg-amber-50 text-amber-900 border-amber-200' };
    case 'nitro':
      return { label: 'Nitro / Glow', cls: 'bg-rose-50 text-rose-900 border-rose-200' };
    case 'rotary':
      return { label: 'Wankel Rotary', cls: 'bg-purple-50 text-purple-900 border-purple-200' };
    case 'electric':
      return { label: 'Electric / Jet Kit', cls: 'bg-sky-50 text-sky-900 border-sky-200' };
    case 'steam':
      return { label: 'Live Steam', cls: 'bg-orange-50 text-orange-900 border-orange-200' };
    case 'stirling':
      return { label: 'Stirling / Vacuum', cls: 'bg-teal-50 text-teal-900 border-teal-200' };
    default:
      return { label: 'Base / Kit', cls: 'bg-emerald-50 text-emerald-900 border-emerald-200' };
  }
}

function docBadge(docType: string): { label: string; cls: string } {
  switch (docType) {
    case 'wiring':
      return { label: 'Wiring Diagram', cls: 'bg-amber-100/80 text-amber-950 border-amber-300' };
    case 'base':
      return { label: 'Base Guide', cls: 'bg-emerald-100/70 text-emerald-950 border-emerald-300' };
    case 'vehicle':
      return { label: 'RC Chassis', cls: 'bg-sky-100/70 text-sky-950 border-sky-300' };
    default:
      return { label: 'Operating Manual', cls: 'bg-[#f6ede0] text-[var(--site-ink)] border-[#dfd0b8]' };
  }
}

export default function ManualsLibraryClient({
  initialManuals,
  initialQuery = '',
}: ManualsLibraryClientProps) {
  const { href } = usePublicI18n();
  const [query, setQuery] = useState(initialQuery);
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [docType, setDocType] = useState('all');
  const [fuelType, setFuelType] = useState('all');
  const [language, setLanguage] = useState('ALL');

  const brandOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of initialManuals) {
      const b = (m.brand || '').trim();
      if (b) counts.set(b, (counts.get(b) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [initialManuals]);

  const filteredManuals = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return initialManuals.filter((m) => {
      if (brandFilter !== 'ALL' && m.brand !== brandFilter) return false;
      if (docType !== 'all' && m.doc_type !== docType) return false;
      if (fuelType !== 'all' && m.fuel_type !== fuelType) return false;
      if (language !== 'ALL' && m.language !== language) return false;
      if (tokens.length > 0) {
        const hay = [
          m.model_code,
          m.model_group,
          m.title,
          m.brand,
          m.aliases || '',
          m.summary || '',
          m.doc_type,
          m.fuel_type,
          m.language,
          ...(m.products || []).map((p) => `${p.name} ${p.sku}`),
        ]
          .join(' ')
          .toLowerCase();
        const hayCompact = hay.replace(/[-_\s]/g, '');
        for (const tok of tokens) {
          const tokCompact = tok.replace(/[-_\s]/g, '');
          if (!hay.includes(tok) && (!tokCompact || !hayCompact.includes(tokCompact))) {
            return false;
          }
        }
      }
      return true;
    });
  }, [initialManuals, query, brandFilter, docType, fuelType, language]);

  const groupedModels = useMemo<ModelGroupCard[]>(() => {
    const map = new Map<string, ModelGroupCard>();
    for (const m of filteredManuals) {
      const key = m.model_group || m.model_code || String(m.id);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          groupKey: key,
          modelCode: m.model_code,
          brand: m.brand,
          fuelType: m.fuel_type,
          primarySummary: m.summary,
          keySpecs: { ...(m.key_specs || {}) },
          manuals: [m],
          products: [...(m.products || [])],
          sortOrder: m.sort_order,
        });
      } else {
        existing.manuals.push(m);
        // Prefer English operating manual summary & richer specs as card header
        if (m.language === 'EN' && m.doc_type === 'manual') {
          existing.primarySummary = m.summary;
          existing.modelCode = m.model_code;
          if (m.key_specs && Object.keys(m.key_specs).length >= Object.keys(existing.keySpecs).length) {
            existing.keySpecs = { ...m.key_specs };
          }
        }
        // Merge linked products cleanly
        if (m.products && m.products.length > 0) {
          const seen = new Set(existing.products.map((p) => p.id));
          for (const p of m.products) {
            if (!seen.has(p.id)) {
              seen.add(p.id);
              existing.products.push(p);
            }
          }
        }
      }
    }

    const list = Array.from(map.values());
    for (const grp of list) {
      grp.manuals.sort((a, b) => {
        const langRank = (x: string) => (x === 'EN' ? 0 : 1);
        const typeRank = (x: string) => (x === 'manual' ? 0 : x === 'wiring' ? 1 : 2);
        if (langRank(a.language) !== langRank(b.language)) {
          return langRank(a.language) - langRank(b.language);
        }
        if (typeRank(a.doc_type) !== typeRank(b.doc_type)) {
          return typeRank(a.doc_type) - typeRank(b.doc_type);
        }
        return a.sort_order - b.sort_order;
      });
      grp.products.sort((a, b) => b.price - a.price);
      grp.products = grp.products.slice(0, 4);
    }
    list.sort((a, b) => a.sortOrder - b.sortOrder);
    return list;
  }, [filteredManuals]);

  const totalModels = useMemo(() => new Set(initialManuals.map((m) => m.model_group)).size, [initialManuals]);
  const hasFilters = Boolean(
    query.trim() || brandFilter !== 'ALL' || docType !== 'all' || fuelType !== 'all' || language !== 'ALL',
  );

  const clearAll = () => {
    setQuery('');
    setBrandFilter('ALL');
    setDocType('all');
    setFuelType('all');
    setLanguage('ALL');
  };

  return (
    <div className="kv-auth-shell min-h-screen">
      {/* Hero + Instant Model Search */}
      <section className="border-b-2 border-[var(--site-ink)]/12 px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-14 lg:px-8">
        <div className="kv-container">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--site-ink)] shadow-[2px_2px_0_var(--site-ink)]">
              <DocumentTextIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
              Official PDF Documentation Center
            </span>

            <h1 className="kv-display mt-5 text-3xl font-extrabold tracking-tight text-[var(--site-ink)] sm:text-5xl">
              Model Engine Manuals &amp; Wiring Diagrams
            </h1>

            <p className="mx-auto mt-3.5 max-w-2xl text-sm leading-relaxed text-[var(--site-muted)] sm:text-base">
              Search by engine model code to view or download official PDF assembly manuals, starter wiring schematics,
              exploded views, and parts lists — free for every builder.
            </p>

            {/* Quick Stats Pills */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[var(--site-ink)]/85">
              <span className="rounded-full border border-[#dfd2be] bg-white px-3 py-1">
                {initialManuals.length} Official PDFs
              </span>
              <span className="rounded-full border border-[#dfd2be] bg-white px-3 py-1">
                {totalModels} Engine Models &amp; Kits
              </span>
              <span className="rounded-full border border-[#dfd2be] bg-white px-3 py-1">
                {brandOptions.length} Engine Brands
              </span>
              <span className="rounded-full border border-[#dfd2be] bg-white px-3 py-1">
                Multi-Language Editions
              </span>
            </div>

            {/* Instant Search Box */}
            <div className="mx-auto mt-7 max-w-2xl">
              <div className="relative">
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--site-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search model code or keyword (e.g. FS-V800WGPC, FS-L200GC, ST-NF2, RS-L200, wiring)..."
                  aria-label="Search manuals by model code"
                  className="w-full rounded-2xl border-2 border-[var(--site-ink)] bg-white py-3.5 pl-12 pr-11 text-sm font-medium text-[var(--site-ink)] shadow-[4px_4px_0_var(--site-ink)] placeholder:text-[var(--site-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--site-primary)]/30 sm:py-4 sm:text-base"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--site-muted)] hover:bg-[#f3eadb] hover:text-[var(--site-ink)]"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                ) : null}
              </div>

              {/* Popular Model Quick Chips */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[var(--site-muted)]">
                  Popular:
                </span>
                {POPULAR_MODELS.map((chip) => {
                  const active = query.trim().toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setQuery(active ? '' : chip)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white'
                          : 'border-[#dfd2be] bg-white text-[var(--site-ink)] hover:border-[var(--site-primary)] hover:text-[var(--site-primary)]'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filters + Grouped Model Library */}
      <section className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="kv-container space-y-6">
          {/* Filter Bar */}
          <div className="rounded-2xl border border-[#e3d6c2] bg-white p-4 shadow-[0_6px_18px_-14px_rgba(31,27,24,0.18)] sm:p-5">
            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)] mr-1">
                  <FunnelIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Type:
                </span>
                {DOC_TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDocType(opt.id)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                      docType === opt.id
                        ? 'border-[var(--site-primary)] bg-[var(--site-primary)] text-white'
                        : 'border-[#e4d7c3] bg-[#fbf7f0] text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  aria-label="Filter by engine brand"
                  className="rounded-xl border border-[#dfd2be] bg-[#fbf7f0] px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none"
                >
                  <option value="ALL">All Brands ({initialManuals.length})</option>
                  {brandOptions.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name} ({b.count})
                    </option>
                  ))}
                </select>

                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value)}
                  aria-label="Filter by engine fuel type"
                  className="rounded-xl border border-[#dfd2be] bg-[#fbf7f0] px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none"
                >
                  {FUEL_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  aria-label="Filter by language"
                  className="rounded-xl border border-[#dfd2be] bg-[#fbf7f0] px-3 py-1.5 text-xs font-bold text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:outline-none"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {hasFilters ? (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="rounded-xl border border-[#e2d4be] bg-white px-3 py-1.5 text-xs font-bold text-[var(--site-primary)] hover:bg-rose-50"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e7d8] pt-2.5 text-xs text-[var(--site-muted)]">
              <span>
                Showing <strong className="text-[var(--site-ink)]">{filteredManuals.length}</strong> PDF
                {filteredManuals.length === 1 ? '' : 's'} across{' '}
                <strong className="text-[var(--site-ink)]">{groupedModels.length}</strong> model
                {groupedModels.length === 1 ? '' : 's'}
                {query.trim() ? (
                  <>
                    {' '}
                    matching &ldquo;<span className="font-semibold text-[var(--site-ink)]">{query.trim()}</span>&rdquo;
                  </>
                ) : null}
              </span>
              <span className="hidden sm:inline">
                Tip: Order confirmation emails automatically include PDF links for matched models.
              </span>
            </div>
          </div>

          {/* Empty State */}
          {groupedModels.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#dccdb6] bg-white px-6 py-14 text-center">
              <DocumentTextIcon className="mx-auto h-11 w-11 text-[var(--site-muted)]/60" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-extrabold text-[var(--site-ink)]">
                No manuals matched &ldquo;{query}&rdquo;
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--site-muted)]">
                Try searching a shorter model code like <code className="font-mono font-bold">V800</code>,{' '}
                <code className="font-mono font-bold">L400</code>, <code className="font-mono font-bold">L200</code>, or{' '}
                <code className="font-mono font-bold">S100</code>, or contact our team if you need a specific PDF.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-ink)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--site-primary)] hover:border-[var(--site-primary)]"
                >
                  Show All Manuals
                </button>
                <Link
                  href={href('/contact')}
                  className="rounded-xl border-2 border-[var(--site-ink)] bg-white px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] hover:bg-[#fbf7f0]"
                >
                  Request a Manual
                </Link>
              </div>
            </div>
          ) : (
            /* Model Group Cards Grid */
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {groupedModels.map((group) => {
                const fBadge = fuelBadge(group.fuelType);
                const specEntries = Object.entries(group.keySpecs || {}).slice(0, 4);

                return (
                  <article
                    key={group.groupKey}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[var(--site-ink)]/15 bg-white shadow-[0_8px_24px_-18px_rgba(31,27,24,0.22)] transition-all hover:border-[var(--site-ink)]/35"
                  >
                    <div className="p-5 sm:p-6">
                      {/* Card Header */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={href(`/brands/${brandToSlug(group.brand)}`)}
                              className="rounded-md bg-[var(--site-ink)] px-2 py-0.5 font-mono text-[11px] font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[var(--site-primary)]"
                            >
                              {group.brand}
                            </Link>
                            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${fBadge.cls}`}>
                              {fBadge.label}
                            </span>
                          </div>
                          <h2 className="kv-display mt-2 text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
                            {group.modelCode}
                          </h2>
                        </div>
                        <span className="rounded-full border border-[#e5d8c3] bg-[#fbf7f0] px-2.5 py-1 text-[11px] font-extrabold text-[var(--site-muted)]">
                          {group.manuals.length} PDF{group.manuals.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      {group.primarySummary ? (
                        <p className="mt-2 text-xs leading-relaxed text-[var(--site-muted)] sm:text-sm">
                          {group.primarySummary}
                        </p>
                      ) : null}

                      {/* Key Specs Strip */}
                      {specEntries.length > 0 ? (
                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          {specEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded-lg border border-[#ece1cf] bg-[#fbf7f0] px-2.5 py-1 text-[11px] font-semibold text-[var(--site-ink)]/85"
                            >
                              {v}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {/* PDF Download Rows */}
                      <div className="mt-4 space-y-2.5">
                        {group.manuals.map((m) => {
                          const dBadge = docBadge(m.doc_type);
                          const isWiring = m.doc_type === 'wiring';
                          const isBase = m.doc_type === 'base';
                          const meta = [
                            m.pages > 0 ? `${m.pages} pages` : '',
                            formatBytes(m.file_size_bytes),
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <div
                              key={m.id}
                              className="flex flex-col gap-2.5 rounded-xl border border-[#e7dcc9] bg-[#fdfaf5] p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e4d6bf] bg-white text-[var(--site-primary)]">
                                  {isWiring ? (
                                    <BoltIcon className="h-4 w-4" aria-hidden="true" />
                                  ) : isBase ? (
                                    <WrenchScrewdriverIcon className="h-4 w-4" aria-hidden="true" />
                                  ) : (
                                    <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${dBadge.cls}`}>
                                      {dBadge.label}
                                    </span>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                        m.language === 'EN'
                                          ? 'border-blue-200 bg-blue-50 text-blue-900'
                                          : 'border-stone-200 bg-stone-100 text-stone-700'
                                      }`}
                                    >
                                      {m.language === 'CN' ? '中文 CN' : 'English EN'}
                                    </span>
                                    {meta ? (
                                      <span className="font-mono text-[11px] text-[var(--site-muted)]">{meta}</span>
                                    ) : null}
                                  </div>
                                  <Link
                                    href={href(`/manuals/${m.slug}`)}
                                    className="mt-1 block truncate text-xs font-bold text-[var(--site-ink)] transition-colors hover:text-[var(--site-primary)] hover:underline sm:text-[13px]"
                                  >
                                    {m.title}
                                  </Link>
                                </div>
                              </div>

                              <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:flex sm:items-center">
                                <a
                                  href={m.preview_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--site-ink)] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors hover:bg-[var(--site-primary)]"
                                >
                                  <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>View</span>
                                </a>
                                <a
                                  href={m.download_url}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#d6c7b0] bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--site-ink)] transition-colors hover:border-[var(--site-ink)] hover:bg-[#f5ecdc]"
                                >
                                  <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>PDF</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Linked Compatible Products Footer */}
                    {group.products.length > 0 ? (
                      <div className="border-t border-[#efe6d7] bg-[#faf5ec] px-5 py-3.5 sm:px-6">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-muted)]">
                          Compatible Engines &amp; Starter Kits in Store
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {group.products.map((prod) => (
                            <Link
                              key={prod.id}
                              href={href(`/products/${prod.slug}`)}
                              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#e3d5be] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--site-ink)] transition-colors hover:border-[var(--site-primary)] hover:text-[var(--site-primary)]"
                            >
                              <span className="truncate max-w-[200px] sm:max-w-[240px]">{prod.name}</span>
                              {prod.price > 0 ? (
                                <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--site-primary)]">
                                  {formatCurrency(prod.price)}
                                </span>
                              ) : null}
                            </Link>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}

          {/* Cross-Link Strip to Deep-Dive Guides & Forum */}
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Link
              href={href('/blog')}
              className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-[var(--site-ink)] bg-[#fffbeb] p-5 shadow-[4px_4px_0_var(--site-ink)] transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--site-ink)] bg-white text-[#d97706]">
                  <BookOpenIcon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b45309]">
                    Workshop Guides
                  </span>
                  <h3 className="kv-display mt-0.5 text-lg font-extrabold text-[var(--site-ink)]">
                    Wiring, Fuel Ratios &amp; Carb Tuning Guides
                  </h3>
                  <p className="mt-1 text-xs text-[var(--site-muted)]">
                    Step-by-step technical guides distilled from factory manuals: CDI wiring pinouts, 25:1/30:1 mix, break-in &amp; no-start checklists.
                  </p>
                </div>
              </div>
              <ArrowRightIcon className="h-5 w-5 shrink-0 text-[var(--site-ink)] transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              href={href('/forum')}
              className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-[var(--site-ink)] bg-[#fff5f5] p-5 shadow-[4px_4px_0_var(--site-ink)] transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--site-ink)] bg-white text-[var(--site-primary)]">
                  <ChatBubbleLeftRightIcon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-primary)]">
                    Builders Community
                  </span>
                  <h3 className="kv-display mt-0.5 text-lg font-extrabold text-[var(--site-ink)]">
                    Stuck on a Build or Need Timing Help?
                  </h3>
                  <p className="mt-1 text-xs text-[var(--site-muted)]">
                    Ask in the Kavten Community Forum or share photos of your build for hands-on advice from fellow model engine builders.
                  </p>
                </div>
              </div>
              <ArrowRightIcon className="h-5 w-5 shrink-0 text-[var(--site-ink)] transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
