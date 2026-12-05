import { cleanBoxLines } from '@/lib/product-facts';

/**
 * Turns a stored plain-text product description into display blocks.
 *
 * Catalogue descriptions follow a loose convention:
 *   intro paragraph
 *   "Technical Notes" / "Product Details" / ... heading + "- Label: text" bullets
 *   care paragraph ("... Recommended for ages 16 and up.")
 *   "Safety note: ..." paragraph
 *   "What's in the Box" + "• Item × 1" bullets
 *
 * Anything that does not match is kept as a plain paragraph, so no text is ever dropped.
 */
export type DescriptionBlock =
  | { kind: 'lead'; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: Array<{ label: string; text: string }> }
  | { kind: 'callout'; tone: 'safety' | 'note'; label: string; text: string }
  | { kind: 'box'; title: string; items: string[] };

const KNOWN_HEADINGS = new Set([
  'technical notes', 'product details', 'build details', 'workshop notes', 'highlights', 'features',
  'key features', 'overview', 'specifications', 'specs', 'details', 'notes', 'usage', 'how it works',
  'compatibility', 'installation', 'maintenance', 'care', 'about this item', 'description',
]);
const BOX_HEADING_RE = /^(what'?s in the box|in the box|package (contents?|includes|list)|packing list)\s*:?$/i;
const LIST_RE = /^([-•*]|\d{1,2}[.)])\s+/;
const ORDERED_RE = /^\d{1,2}[.)]\s+/;
const CALLOUT_RE = /^(safety note|safety|warning|caution|important|note|tip)\s*[:：–-]\s+/i;

function isHeadingLine(line: string, hasBody: boolean): boolean {
  const bare = line.replace(/[:：]\s*$/, '').trim();
  if (!bare || bare.length > 60 || LIST_RE.test(line)) return false;
  if (KNOWN_HEADINGS.has(bare.toLowerCase())) return true;
  // A short line without sentence punctuation that introduces more lines reads as a heading.
  return hasBody && !/[.!?,;]$/.test(bare) && bare.split(/\s+/).length <= 7 && /^[A-Z0-9]/.test(bare);
}

/** "- Reinforced chassis: text" -> { label: "Reinforced chassis", text: "text" } (decimals like "2.4GHz" allowed). */
function splitLabel(item: string): { label: string; text: string } {
  const idx = item.indexOf(': ');
  if (idx >= 2 && idx <= 70) {
    const label = item.slice(0, idx).trim();
    const text = item.slice(idx + 2).trim();
    if (text && label.split(/\s+/).length <= 9 && !/[!?]|\.\s/.test(label)) return { label, text };
  }
  return factSentence(item) ?? { label: '', text: item };
}

// Catalogue import wrote spec bullets as fixed sentence templates. Shown as "Label: value"
// (display only; the stored text is untouched). Only the template filler words are dropped.
const FACT_TEMPLATES: Array<[RegExp, (m: RegExpMatchArray) => { label: string; text: string }]> = [
  [/^The catalog lists (.{2,40}?) as (.+?)\.?$/i, (m) => ({ label: m[1], text: m[2] })],
  [/^For this version, (.{2,40}?) is recorded as (.+?)\.?$/i, (m) => ({ label: m[1], text: m[2] })],
  [/^The specification sheet gives (.{2,40}?) at (.+?)\.?$/i, (m) => ({ label: m[1], text: m[2] })],
  [/^The listed build uses (.+?)\.?$/i, (m) => ({ label: 'Materials', text: m[1] })],
  [/^Its stated scale is ([^,]+?)(?:, giving the model a defined display proportion)?\.?$/i, (m) => ({ label: 'Scale', text: m[1] })],
  [/^The listed footprint is (.+?)\.?$/i, (m) => ({ label: 'Dimensions', text: m[1] })],
  [/^The kit contains more than ([\d,]+) pieces\.?$/i, (m) => ({ label: 'Parts', text: `More than ${m[1]} pieces` })],
  [/^The fitment reference is (.+?), which should be checked before installation\.?$/i, (m) => ({ label: 'Fits', text: `${m[1]} (check before installing)` })],
];

function factSentence(item: string): { label: string; text: string } | null {
  for (const [re, build] of FACT_TEMPLATES) {
    const m = item.match(re);
    if (m) {
      const { label, text } = build(m);
      return { label: upperFirst(label.trim()), text: upperFirst(text.trim()) };
    }
  }
  return null;
}

const HAZARD_RE = /\b(small (precision )?(parts|fasteners)|sharp|metal edges|hot|burn|flame|fuel|choking|children|adult|supervis)/i;
const upperFirst = (s: string) => s.replace(/^\s*([a-z])/, (_m, c: string) => c.toUpperCase());

function pushLines(out: DescriptionBlock[], lines: string[]) {
  let i = 0;
  while (i < lines.length) {
    if (LIST_RE.test(lines[i])) {
      const ordered = ORDERED_RE.test(lines[i]);
      const items: Array<{ label: string; text: string }> = [];
      while (i < lines.length && LIST_RE.test(lines[i])) {
        items.push(splitLabel(lines[i].replace(LIST_RE, '').trim()));
        i++;
      }
      out.push({ kind: 'list', ordered, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && !LIST_RE.test(lines[i])) {
      para.push(lines[i]);
      i++;
    }
    const text = para.join('\n');
    const callout = text.match(CALLOUT_RE);
    if (callout) {
      const word = callout[1].toLowerCase();
      const body = text.slice(callout[0].length).trim();
      const tone = /safety|warning|caution/.test(word) || HAZARD_RE.test(body) ? 'safety' : 'note';
      const label = word === 'safety' ? 'Safety note' : callout[1].replace(/^./, (c) => c.toUpperCase());
      out.push({ kind: 'callout', tone, label, text: upperFirst(body) });
    } else {
      out.push({ kind: 'para', text });
    }
  }
}

export function parseDescriptionBlocks(description: string): DescriptionBlock[] {
  const source = String(description || '').replace(/\r\n/g, '\n').trim();
  if (!source) return [];
  const out: DescriptionBlock[] = [];
  const chunks = source.split(/\n\s*\n/);

  for (const chunk of chunks) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;

    if (BOX_HEADING_RE.test(lines[0])) {
      const items = cleanBoxLines(lines.slice(1));
      if (items.length) {
        out.push({ kind: 'box', title: "What's in the box", items });
        continue;
      }
    }

    if (isHeadingLine(lines[0], lines.length > 1)) {
      out.push({ kind: 'heading', text: lines[0].replace(/[:：]\s*$/, '').trim() });
      pushLines(out, lines.slice(1));
      continue;
    }

    pushLines(out, lines);
  }

  // The opening paragraph is the summary: give it lead styling.
  if (out[0]?.kind === 'para') out[0] = { kind: 'lead', text: out[0].text };
  return out;
}

/** Splits text into plain and emphasised runs: **bold** and "Recommended for ages N and up". */
export function emphasisRuns(text: string): Array<{ text: string; strong: boolean }> {
  const re = /\*\*([^*\n]+)\*\*|(Recommended for ages \d+\s*(?:and up|\+))/gi;
  const runs: Array<{ text: string; strong: boolean }> = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) runs.push({ text: text.slice(last, idx), strong: false });
    runs.push({ text: m[1] ?? m[2] ?? m[0], strong: true });
    last = idx + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), strong: false });
  return runs;
}
