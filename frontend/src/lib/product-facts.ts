import type { Product } from '@/types';

export type ProductFact = { key: string; label: string; value: string };

function clean(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().replace(/[;。.]+$/, '').trim();
}

function parseSpecs(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k.trim().toLowerCase(), clean(v)]));
    }
  } catch { /* ignore malformed specs */ }
  return {};
}

function attributeMap(product: Product): Record<string, string> {
  return Object.fromEntries((product.attributes || []).map((a) => [a.attribute_name.trim().toLowerCase(), clean(a.attribute_value)]));
}

function pick(source: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (source[key]) return source[key];
  }
  return '';
}

function inferBuild(product: Product, specs: Record<string, string>): string {
  const form = specs.form;
  if (form) return form;
  const text = `${product.name} ${product.short_description || ''}`.toLowerCase();
  if (/\b(rtr|rtf|ready[- ]to[- ](run|fly))\b/.test(text)) return 'Ready to run';
  if (/\b(diy|kit|assembly|build your own)\b/.test(text)) return 'DIY kit';
  if (/\bassembled\b/.test(text)) return 'Assembled';
  return '';
}

function inferPower(product: Product, specs: Record<string, string>, attrs: Record<string, string>, categorySlug: string): string {
  const explicit = attrs['power source'] || specs.fuel || specs['power supply'];
  if (explicit) return explicit.length > 60 ? `${explicit.slice(0, 57).trimEnd()}...` : explicit;
  if (categorySlug === 'low-temperature-stirling') return 'Hot water or hand heat';
  if (categorySlug.includes('stirling') || categorySlug === 'vacuum-engines') return 'Heat from a burner';
  if (categorySlug === 'steam-engines') return 'Live steam';
  return '';
}

// Lines that are never physical items: FAQ, "shop/click here" links, related-product lists, section labels.
const BOX_NOISE_RE = /\?|\b(faq|click|blogs?|you might like|let us know|know more|find more|chatgpt)\b|\bhere\b|^is listed as\b/i;

/** Packing list lines published under the "What's in the Box" heading. */
export function productBoxContents(product: Product, limit = 8): string[] {
  const text = String(product.description || '').replace(/\r\n/g, '\n');
  const start = text.search(/What's in the Box\s*\n/i);
  if (start < 0) return [];
  const block = text.slice(start).split(/\n\s*\n/)[0] || '';
  return cleanBoxLines(block.split('\n').slice(1)).slice(0, limit);
}

/** Bullet lines of a packing list -> clean item strings ("Name × 2"). Shared by Key facts and the description. */
export function cleanBoxLines(lines: string[]): string[] {
  const items: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!/^[•\-*]\s*/.test(line)) continue;
    const item = line.replace(/^[•\-*]\s*/, '').replace(/\s*\*\s*/, ' × ').trim();
    const name = item.replace(/\s*×\s*\d+[^×]*$/, '').trim();
    if (!name) continue;
    if (BOX_NOISE_RE.test(name) || /:\s*$/.test(name) || name.length > 90) {
      // A leading "Package content:" label is skipped; anything after FAQ/links is not packing content.
      if (items.length) break;
      continue;
    }
    items.push(item);
  }
  return items;
}

/** "Spark Plugs × 8" -> { name: "Spark Plugs", qty: "8" }; "Kit × 1 set" -> qty "1 set". */
export function splitBoxItem(item: string): { name: string; qty: string } {
  const m = item.match(/^(.*?)\s*×\s*(\d+(?:\s*[A-Za-z]+)?)\s*$/);
  return m && m[1].trim() ? { name: m[1].trim(), qty: m[2].trim() } : { name: item.trim(), qty: '' };
}

export function getProductFacts(product: Product, categorySlug = ''): ProductFact[] {
  const specs = parseSpecs(product.technical_specs);
  const attrs = attributeMap(product);
  const facts: ProductFact[] = [];
  const add = (key: string, label: string, value: string) => {
    if (value) facts.push({ key, label, value });
  };
  add('brand', 'Brand', clean(product.brand));
  add('power', 'Power source', inferPower(product, specs, attrs, categorySlug));
  add('engine', 'Engine type', attrs['engine type'] || specs['engine type'] || specs.cylinder || '');
  add('cylinders', 'Cylinders', attrs.cylinders || '');
  add('displacement', 'Displacement', specs.displacement || attrs.displacement || '');
  add('build', 'Build', inferBuild(product, specs));
  add('difficulty', 'Assembly difficulty', specs['assembly difficulty'] || '');
  add('assembly', 'Assembly time', specs['assembly time'] || '');
  add('parts', 'Number of parts', pick(specs, ['number of parts', 'parts', 'pieces', 'piece count']));
  add('scale', 'Scale', specs.scale || '');
  add('age', 'Recommended age', pick(specs, ['age', 'ages', 'recommended age']));
  add('material', 'Material', specs.material || '');
  add('size', 'Size', pick(specs, ['product dimensions', 'product size', 'size', 'dimensions']));
  add('weight', 'Weight', pick(specs, ['product weight', 'weight', 'net weight']));
  add('options', 'Versions', attrs.options || '');
  return facts;
}

/** Prices of the purchasable configurations (falls back to the legacy "Versions & Prices" attribute). */
export function productVariantPrices(product: Product): number[] {
  const configured = (product.variants || [])
    .filter((v) => v.is_active !== false)
    .map((v) => Number(v.price))
    .filter((n) => n > 0);
  if (configured.length > 0) return configured;
  const listing = (product.attributes || []).find((a) => a.attribute_name === 'Versions & Prices')?.attribute_value || '';
  return [...listing.matchAll(/\$([0-9]+(?:\.[0-9]+)?)/g)].map((m) => Number(m[1])).filter((n) => n > 0);
}

/** Product name without trailing marketing segments, for questions and summaries. */
export function shortProductName(product: Product): string {
  const name = clean(product.name);
  const first = name.split(/\s+[-–|]\s+/)[0];
  const candidate = first.length >= 16 ? first : name;
  return candidate.length > 80 ? `${candidate.slice(0, 77).replace(/\s+\S*$/, '')}...` : candidate;
}

/** First complete sentence of the record copy, used as an answer-first summary. */
export function productLeadSentence(product: Product): string {
  const source = clean(product.short_description) || clean(String(product.description || '').split('\n').find((line) => line.trim().length > 40));
  const text = source.replace(/^[.•\s]+/, '').replace(/\.{3}$/, '');
  const sentence = text.match(/^.{40,260}?[.!?](?=\s|$)/)?.[0] || text;
  const trimmed = sentence.length > 260 ? `${sentence.slice(0, 257).replace(/\s+\S*$/, '')}...` : sentence;
  return trimmed && !/[.!?]$/.test(trimmed) ? `${trimmed}.` : trimmed;
}

// Unbranded / white-label items are catalogued under the store's own house
// label. Kavten does not manufacture them, so copy must never say "made by
// Kavten" and the label is not prepended to product names.
export const HOUSE_BRAND = 'Kavten';

export function isHouseBrand(brand?: string | null): boolean {
  return String(brand || '').trim().toLowerCase() === HOUSE_BRAND.toLowerCase();
}
