'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, MinusIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { ProductFacetOption, ProductFacets } from '@/services/product.service';

export interface CatalogFilterValues {
  brand: string;
  min_price: string;
  max_price: string;
  on_sale: string;
  in_stock: string;
  is_featured: string;
  engine_type: string;
  power_source: string;
  cylinders: string;
}

export const EMPTY_CATALOG_FILTERS: CatalogFilterValues = {
  brand: '',
  min_price: '',
  max_price: '',
  on_sale: '',
  in_stock: '',
  is_featured: '',
  engine_type: '',
  power_source: '',
  cylinders: '',
};

function parseCsv(value: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function toggleCsv(current: string, item: string): string {
  const list = parseCsv(current);
  const exists = list.includes(item);
  const next = exists ? list.filter((x) => x !== item) : [...list, item];
  return next.join(',');
}

export function countActiveCatalogFilters(values: CatalogFilterValues): number {
  let count = 0;
  count += parseCsv(values.brand).length;
  count += parseCsv(values.engine_type).length;
  count += parseCsv(values.power_source).length;
  count += parseCsv(values.cylinders).length;
  if (values.on_sale === 'true') count += 1;
  if (values.in_stock === 'true') count += 1;
  if (values.is_featured === 'true') count += 1;
  if (values.min_price || values.max_price) count += 1;
  return count;
}

function formatCylinderLabel(raw: string): string {
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) {
    return n === 1 ? '1 Cylinder' : `${n} Cylinders`;
  }
  return raw;
}

interface FilterSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

function FilterSection({ title, defaultOpen = true, children }: FilterSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="kv-filter-section">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="kv-filter-section-btn"
      >
        <span>{title}</span>
        {open ? (
          <MinusIcon className="h-3.5 w-3.5 shrink-0 opacity-65" aria-hidden="true" />
        ) : (
          <PlusIcon className="h-3.5 w-3.5 shrink-0 opacity-65" aria-hidden="true" />
        )}
      </button>
      {open ? <div className="mt-1.5 space-y-0.5">{children}</div> : null}
    </div>
  );
}

interface CheckboxRowProps {
  label: string;
  count?: number;
  checked: boolean;
  accent?: 'red' | 'default';
  onChange: () => void;
}

function CheckboxRow({ label, count, checked, accent = 'default', onChange }: CheckboxRowProps) {
  return (
    <label className={`kv-filter-row ${checked ? 'kv-filter-row-active' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span className={`kv-filter-check ${checked ? 'kv-filter-check-on' : ''}`} aria-hidden="true">
        {checked ? <CheckIcon className="h-3 w-3 stroke-[3]" /> : null}
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-[13px] leading-snug ${
          checked
            ? 'font-bold text-[var(--site-ink)]'
            : accent === 'red'
              ? 'font-semibold text-[var(--site-primary)]'
              : 'font-medium text-slate-700'
        }`}
      >
        {label}
      </span>
      {typeof count === 'number' ? (
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-400">
          ({count})
        </span>
      ) : null}
    </label>
  );
}

interface MultiFacetGroupProps {
  title: string;
  options: ProductFacetOption[];
  selectedCsv: string;
  onToggle: (value: string) => void;
  formatLabel?: (value: string) => string;
  initialLimit?: number;
  defaultOpen?: boolean;
}

function MultiFacetGroup({
  title,
  options,
  selectedCsv,
  onToggle,
  formatLabel,
  initialLimit = 7,
  defaultOpen = true,
}: MultiFacetGroupProps) {
  const [showAll, setShowAll] = useState(false);
  const selected = useMemo(() => new Set(parseCsv(selectedCsv)), [selectedCsv]);

  // Keep any currently-selected option visible even if it falls outside initialLimit
  const visible = useMemo(() => {
    if (showAll || options.length <= initialLimit) return options;
    const head = options.slice(0, initialLimit);
    const headSet = new Set(head.map((o) => o.value));
    const extraSelected = options.filter((o) => !headSet.has(o.value) && selected.has(o.value));
    return [...head, ...extraSelected];
  }, [options, showAll, initialLimit, selected]);

  if (options.length === 0) return null;

  return (
    <FilterSection title={title} defaultOpen={defaultOpen}>
      {visible.map((opt) => (
        <CheckboxRow
          key={opt.value}
          label={formatLabel ? formatLabel(opt.value) : opt.value}
          count={opt.count}
          checked={selected.has(opt.value)}
          onChange={() => onToggle(opt.value)}
        />
      ))}
      {options.length > initialLimit ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-bold text-[var(--site-primary)] transition-colors hover:text-[var(--site-ink)]"
        >
          {showAll ? 'Show less' : `Show all (${options.length})`}
        </button>
      ) : null}
    </FilterSection>
  );
}

interface CatalogFiltersSidebarProps {
  facets: ProductFacets;
  values: CatalogFilterValues;
  onChange: (patch: Partial<CatalogFilterValues>) => void;
  onClearAll: () => void;
  onClose?: () => void;
  className?: string;
}

export default function CatalogFiltersSidebar({
  facets,
  values,
  onChange,
  onClearAll,
  onClose,
  className = '',
}: CatalogFiltersSidebarProps) {
  const [minDraft, setMinDraft] = useState(values.min_price);
  const [maxDraft, setMaxDraft] = useState(values.max_price);

  useEffect(() => {
    setMinDraft(values.min_price);
    setMaxDraft(values.max_price);
  }, [values.min_price, values.max_price]);

  const activeCount = countActiveCatalogFilters(values);

  const sortedCylinders = useMemo(() => {
    return [...facets.cylinders].sort((a, b) => {
      const na = Number(a.value);
      const nb = Number(b.value);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return b.count - a.count;
    });
  }, [facets.cylinders]);

  const activePills = useMemo(() => {
    const pills: Array<{ key: string; label: string; remove: () => void }> = [];
    if (values.on_sale === 'true') {
      pills.push({ key: 'sale', label: 'On Sale', remove: () => onChange({ on_sale: '' }) });
    }
    if (values.is_featured === 'true') {
      pills.push({ key: 'feat', label: 'Staff Picks', remove: () => onChange({ is_featured: '' }) });
    }
    if (values.in_stock === 'true') {
      pills.push({ key: 'stock', label: 'In Stock', remove: () => onChange({ in_stock: '' }) });
    }
    if (values.min_price || values.max_price) {
      const label =
        values.min_price && values.max_price
          ? `$${values.min_price}–$${values.max_price}`
          : values.min_price
            ? `$${values.min_price}+`
            : `Under $${values.max_price}`;
      pills.push({ key: 'price', label, remove: () => onChange({ min_price: '', max_price: '' }) });
    }
    for (const v of parseCsv(values.engine_type)) {
      pills.push({ key: `eng-${v}`, label: v, remove: () => onChange({ engine_type: toggleCsv(values.engine_type, v) }) });
    }
    for (const v of parseCsv(values.power_source)) {
      pills.push({ key: `pwr-${v}`, label: v, remove: () => onChange({ power_source: toggleCsv(values.power_source, v) }) });
    }
    for (const v of parseCsv(values.cylinders)) {
      pills.push({
        key: `cyl-${v}`,
        label: formatCylinderLabel(v),
        remove: () => onChange({ cylinders: toggleCsv(values.cylinders, v) }),
      });
    }
    for (const v of parseCsv(values.brand)) {
      pills.push({ key: `brand-${v}`, label: v, remove: () => onChange({ brand: toggleCsv(values.brand, v) }) });
    }
    return pills;
  }, [values, onChange]);

  const applyCustomPrice = () => {
    const cleanMin = minDraft.replace(/[^0-9.]/g, '');
    const cleanMax = maxDraft.replace(/[^0-9.]/g, '');
    onChange({ min_price: cleanMin, max_price: cleanMax });
  };

  const hasQuickOptions = facets.on_sale > 0 || facets.featured > 0 || facets.in_stock > 0;

  return (
    <div className={`kv-filters-panel ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--site-line)] pb-3">
        <div className="flex items-center gap-2">
          <h2 className="kv-display text-base font-extrabold tracking-tight text-[var(--site-ink)]">
            Filters
          </h2>
          {activeCount > 0 ? (
            <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--site-primary)] px-1.5 text-[11px] font-extrabold text-white">
              {activeCount}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {activeCount > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-bold text-[var(--site-primary)] underline-offset-2 transition-colors hover:text-[var(--site-ink)] hover:underline"
            >
              Clear all
            </button>
          ) : null}
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-[var(--site-cream)] hover:text-[var(--site-ink)]"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Active filter chips */}
      {activePills.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5 border-b border-dashed border-[var(--site-line)] pb-3">
          {activePills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={pill.remove}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--site-ink)]/75 bg-[var(--site-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--site-ink)] transition-colors hover:border-[var(--site-primary)] hover:bg-[var(--site-primary)] hover:text-white"
            >
              <span className="max-w-[9.5rem] truncate">{pill.label}</span>
              <XMarkIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}

      {/* Filter sections */}
      <div className="mt-1 divide-y divide-dashed divide-[var(--site-line)]">
        {/* Deals & Availability */}
        {hasQuickOptions ? (
          <FilterSection title="Highlights" defaultOpen>
            {facets.on_sale > 0 ? (
              <CheckboxRow
                label="On Sale"
                count={facets.on_sale}
                checked={values.on_sale === 'true'}
                accent="red"
                onChange={() => onChange({ on_sale: values.on_sale === 'true' ? '' : 'true' })}
              />
            ) : null}
            {facets.featured > 0 ? (
              <CheckboxRow
                label="Staff Picks"
                count={facets.featured}
                checked={values.is_featured === 'true'}
                onChange={() => onChange({ is_featured: values.is_featured === 'true' ? '' : 'true' })}
              />
            ) : null}
            {facets.in_stock > 0 ? (
              <CheckboxRow
                label="In Stock"
                count={facets.in_stock}
                checked={values.in_stock === 'true'}
                onChange={() => onChange({ in_stock: values.in_stock === 'true' ? '' : 'true' })}
              />
            ) : null}
          </FilterSection>
        ) : null}

        {/* Engine Type */}
        <MultiFacetGroup
          title="Engine Type"
          options={facets.engine_types}
          selectedCsv={values.engine_type}
          onToggle={(v) => onChange({ engine_type: toggleCsv(values.engine_type, v) })}
          initialLimit={7}
          defaultOpen
        />

        {/* Power Source */}
        <MultiFacetGroup
          title="Power Source"
          options={facets.power_sources}
          selectedCsv={values.power_source}
          onToggle={(v) => onChange({ power_source: toggleCsv(values.power_source, v) })}
          initialLimit={6}
          defaultOpen
        />

        {/* Cylinders */}
        <MultiFacetGroup
          title="Cylinders"
          options={sortedCylinders}
          selectedCsv={values.cylinders}
          onToggle={(v) => onChange({ cylinders: toggleCsv(values.cylinders, v) })}
          formatLabel={formatCylinderLabel}
          initialLimit={7}
          defaultOpen={sortedCylinders.length <= 8}
        />

        {/* Brand */}
        <MultiFacetGroup
          title="Brand"
          options={facets.brands}
          selectedCsv={values.brand}
          onToggle={(v) => onChange({ brand: toggleCsv(values.brand, v) })}
          initialLimit={8}
          defaultOpen
        />

        {/* Price Range */}
        <FilterSection title="Price" defaultOpen>
          {facets.price_buckets.map((bucket) => {
            const bMin = bucket.min > 0 ? String(bucket.min) : '';
            const bMax = bucket.max != null ? String(bucket.max) : '';
            const isSelected = values.min_price === bMin && values.max_price === bMax && (bMin !== '' || bMax !== '');
            return (
              <CheckboxRow
                key={bucket.key}
                label={bucket.label}
                count={bucket.count}
                checked={isSelected}
                onChange={() =>
                  onChange(isSelected ? { min_price: '', max_price: '' } : { min_price: bMin, max_price: bMax })
                }
              />
            );
          })}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyCustomPrice();
            }}
            className="mt-2.5 flex items-center gap-1.5 pt-1"
          >
            <input
              type="text"
              inputMode="decimal"
              value={minDraft}
              onChange={(e) => setMinDraft(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="$ Min"
              aria-label="Minimum price"
              className="site-input h-8 w-full min-w-0 px-2 text-xs font-semibold"
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="text"
              inputMode="decimal"
              value={maxDraft}
              onChange={(e) => setMaxDraft(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="$ Max"
              aria-label="Maximum price"
              className="site-input h-8 w-full min-w-0 px-2 text-xs font-semibold"
            />
            <button
              type="submit"
              className="kv-page-go-btn h-8 shrink-0 px-2.5 text-[11px]"
            >
              Go
            </button>
          </form>
        </FilterSection>
      </div>
    </div>
  );
}
