'use client';

import { useMemo } from 'react';
import type { ProductVariant, ProductVariantOption } from '@/types';
import { formatCurrency } from '@/lib/utils';

export function parseVariantOptions(v: Pick<ProductVariant, 'options' | 'name'>): ProductVariantOption[] {
  try {
    const parsed = JSON.parse(v.options || '[]') as ProductVariantOption[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fall through
  }
  return [{ name: 'Option', value: v.name }];
}

/** Default (or cheapest) active variant. */
export function defaultVariant(variants: ProductVariant[] | undefined): ProductVariant | null {
  const active = (variants || []).filter((v) => v.is_active !== false && Number(v.price) > 0);
  if (active.length === 0) return null;
  return active.find((v) => v.is_default) || [...active].sort((a, b) => a.price - b.price)[0];
}

interface Props {
  variants: ProductVariant[];
  selected: ProductVariant | null;
  onSelect: (v: ProductVariant) => void;
}

/**
 * Option-axis selector (e.g. Color × Battery). Each axis renders as a row of
 * chips; choosing a value jumps to the closest matching configuration so a
 * valid, purchasable combination is always selected.
 */
export default function ProductConfigurator({ variants, selected, onSelect }: Props) {
  const active = useMemo(() => variants.filter((v) => v.is_active !== false && Number(v.price) > 0), [variants]);
  const parsed = useMemo(() => active.map((v) => ({ v, opts: parseVariantOptions(v) })), [active]);
  const axes = useMemo(() => {
    const order: string[] = [];
    const values = new Map<string, string[]>();
    for (const { opts } of parsed) {
      for (const o of opts) {
        if (!values.has(o.name)) {
          values.set(o.name, []);
          order.push(o.name);
        }
        const list = values.get(o.name)!;
        if (!list.includes(o.value)) list.push(o.value);
      }
    }
    return order.map((name) => ({ name, values: values.get(name)! }));
  }, [parsed]);

  if (active.length < 2 || !selected) return null;
  const selectedOpts = parseVariantOptions(selected);
  const valueOf = (axis: string) => selectedOpts.find((o) => o.name === axis)?.value;
  const prices = active.map((v) => v.price);
  const showDelta = Math.max(...prices) !== Math.min(...prices);

  const choose = (axis: string, value: string) => {
    const want = new Map(selectedOpts.map((o) => [o.name, o.value]));
    want.set(axis, value);
    let best: ProductVariant | null = null;
    let bestScore = -1;
    for (const { v, opts } of parsed) {
      if (!opts.some((o) => o.name === axis && o.value === value)) continue;
      const score = opts.filter((o) => want.get(o.name) === o.value).length;
      if (score > bestScore) {
        best = v;
        bestScore = score;
      }
    }
    if (best) onSelect(best);
  };

  // For single-axis products, show each chip's own price when prices differ.
  // Also shown when a configuration is discounted, with its was-price struck out.
  const singleAxisVariant = (value: string) => {
    if (axes.length !== 1) return null;
    const v = parsed.find(({ opts }) => opts[0]?.value === value)?.v;
    if (!v) return null;
    const onSale = v.compare_price != null && Number(v.compare_price) > Number(v.price);
    return showDelta || onSale ? { v, onSale } : null;
  };

  const isAvailable = (axis: string, value: string) => {
    // A value is "direct" if a variant with it matches every other current choice.
    return parsed.some(({ opts }) =>
      opts.some((o) => o.name === axis && o.value === value) &&
      opts.every((o) => o.name === axis || valueOf(o.name) === o.value)
    );
  };

  return (
    <section className="mt-5 space-y-4" aria-label="Choose configuration">
      {axes.map((axis) => (
        <fieldset key={axis.name}>
          <legend className="mb-2 text-sm font-bold text-slate-900">
            {axis.name}: <span className="font-semibold text-[var(--site-primary)]">{valueOf(axis.name)}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {axis.values.map((value) => {
              const isSel = valueOf(axis.name) === value;
              const direct = isAvailable(axis.name, value);
              const pv = singleAxisVariant(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => choose(axis.name, value)}
                  className={`pdp-chip rounded-lg border-2 px-3 py-2 text-left text-sm font-semibold ${
                    isSel
                      ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white'
                      : direct
                        ? 'border-slate-200 bg-white text-slate-800 hover:border-[var(--site-ink)]'
                        : 'border-dashed border-slate-200 bg-white text-slate-400 hover:border-slate-400'
                  }`}
                >
                  <span className="block">{value}</span>
                  {pv ? (
                    <span className={`block text-xs font-medium ${isSel ? 'text-white/80' : 'text-slate-500'}`}>
                      {formatCurrency(pv.v.price)}
                      {pv.onSale ? <s className={`ml-1 ${isSel ? 'text-white/60' : 'text-slate-400'}`}>{formatCurrency(Number(pv.v.compare_price))}</s> : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </section>
  );
}
