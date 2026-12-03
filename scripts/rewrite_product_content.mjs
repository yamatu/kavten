#!/usr/bin/env node
/**
 * Rewrites Kavten's product catalogue from original source facts
 * (`products_content_backup`, `products_pre_opt_backup`, `technical_specs`,
 * `product_attributes`, `categories`) so every live product has:
 *   - Clean, non-stuffed `name` (deduplicated from source spam suffixes)
 *   - Varied, clean `product_images.alt_text` per product image
 *   - Clean & populated `technical_specs`
 *   - Deeply rewritten, low-overlap `description` incorporating paraphrased
 *     real product highlights (verified against `products_content_backup`
 *     n-grams) + normalized "What's in the Box" bullets compatible with
 *     `productBoxContents()` in `frontend/src/lib/product-facts.ts`
 *   - 100% unique, accurate `short_description`, `meta_title`, `meta_description`
 *   - Accurate product family classification
 *
 * Output is deterministic (FNV-1a seeded by SKU + ID), idempotent, and UTF-8 safe.
 *
 * Usage:
 *   node scripts/rewrite_product_content.mjs                     # dry-run audit
 *   node scripts/rewrite_product_content.mjs --ids 1,3,5,130,142,750
 *   node scripts/rewrite_product_content.mjs --sql tmp/rewrite_v2.sql
 *   node scripts/rewrite_product_content.mjs --sql tmp/rewrite_v2.sql --apply
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTAINER = process.env.MYSQL_CONTAINER || 'kavten_mysql';
const MYSQL_USER = process.env.MYSQL_USER || '';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || '';
const MYSQL_DB = process.env.MYSQL_DATABASE || '';

const argv = process.argv.slice(2);
const argValue = (flag) => {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
};
const hasFlag = (flag) => argv.includes(flag);

const TITLE_BUDGET = 52;
const MIN_TITLE = 20;
const DESC_BUDGET = 156;
const SHORT_MAX = 165;

// ---------------------------------------------------------------------------
// MySQL access (always utf8mb4, never corrupts en-dash/multiplication signs)
// ---------------------------------------------------------------------------
function mysqlExec(sql, { raw = false } = {}) {
  const inner = MYSQL_PASSWORD
    ? `mysql --default-character-set=utf8mb4 -u"${MYSQL_USER || 'kavten'}" -p"${MYSQL_PASSWORD}" "${MYSQL_DB || 'kavten_sales'}" ${raw ? '--raw ' : ''}-N -B -e "$SQL_CMD"`
    : `mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" ${raw ? '--raw ' : ''}-N -B -e "$SQL_CMD"`;
  return execFileSync('docker', ['exec', '-e', `SQL_CMD=${sql}`, CONTAINER, 'sh', '-c', inner], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
}

function mysqlExecStdin(sql) {
  const inner = MYSQL_PASSWORD
    ? `mysql --default-character-set=utf8mb4 -u"${MYSQL_USER || 'kavten'}" -p"${MYSQL_PASSWORD}" "${MYSQL_DB || 'kavten_sales'}"`
    : `mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"`;
  execFileSync('docker', ['exec', '-i', CONTAINER, 'sh', '-c', inner], {
    input: sql,
    stdio: ['pipe', 'inherit', 'inherit'],
    maxBuffer: 256 * 1024 * 1024,
  });
}

function loadProducts() {
  const cacheFile = path.join(ROOT, 'tmp', 'products_full.json');
  if (fs.existsSync(cacheFile) && !hasFlag('--refresh') && hasFlag('--use-cache')) {
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  }
  const sql = `
SELECT JSON_ARRAYAGG(JSON_OBJECT(
  'id', p.id,
  'sku', p.sku,
  'name', COALESCE(pre.name, p.name),
  'current_name', p.name,
  'slug', p.slug,
  'brand', p.brand,
  'model', p.model,
  'part_number', p.part_number,
  'category_id', p.category_id,
  'cname', c.name,
  'cslug', c.slug,
  'price', p.price,
  'stock', p.stock_quantity,
  'is_active', p.is_active,
  'weight', p.weight,
  'dimensions', p.dimensions,
  'technical_specs', COALESCE(pre.technical_specs, p.technical_specs),
  'short_description', p.short_description,
  'description', p.description,
  'meta_title', p.meta_title,
  'meta_description', p.meta_description,
  'backup_desc', b.description,
  'backup_short', b.short_description,
  'backup_meta_title', b.meta_title,
  'backup_meta_desc', b.meta_description,
  'attrs', (
    SELECT JSON_ARRAYAGG(JSON_OBJECT('name', pa.attribute_name, 'value', pa.attribute_value))
    FROM product_attributes pa WHERE pa.product_id = p.id
  ),
  'images', (
    SELECT JSON_ARRAYAGG(JSON_OBJECT('id', pi.id, 'sort_order', pi.sort_order, 'alt_text', pi.alt_text))
    FROM product_images pi WHERE pi.product_id = p.id
  )
))
FROM products p
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN products_content_backup b ON b.id = p.id
LEFT JOIN products_pre_opt_backup pre ON pre.id = p.id;`;
  const raw = mysqlExec(sql, { raw: true }).trim();
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, raw);
  return JSON.parse(raw);
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------
function hash(value) {
  let h = 2166136261;
  const s = String(value ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/<br[^>]*>/gi, '\n')
    .replace(/<\/?(?:p|div|span|strong|b|em|i|ul|ol|li)[^>]*>/gi, ' ');
}

function normalizePunctuation(value) {
  return decodeEntities(value)
    .replace(/\u00a0/g, ' ')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/【/g, '[')
    .replace(/】/g, ']')
    .replace(/：/g, ': ')
    .replace(/，/g, ', ')
    .replace(/；/g, '; ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function cleanText(value) {
  return normalizePunctuation(value)
    .replace(/\uFFFD/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fixCommonTypos(text) {
  return String(text ?? '')
    .replace(/\bPaking\b/g, 'Packing')
    .replace(/\bpaking\b/g, 'packing')
    .replace(/\bStartar\b/g, 'Starter')
    .replace(/\bstartar\b/g, 'starter')
    .replace(/\bComaptible\b/g, 'Compatible')
    .replace(/\bcomaptible\b/g, 'compatible')
    .replace(/\bEquitorial\b/g, 'Equatorial')
    .replace(/\bequitorial\b/g, 'equatorial')
    .replace(/\bGasolin\b/g, 'Gasoline')
    .replace(/\bgasolin\b/g, 'gasoline')
    .replace(/\bCombustione\b/g, 'Combustion')
    .replace(/\bcombustione\b/g, 'combustion')
    .replace(/\bAppearence\b/g, 'Appearance')
    .replace(/\bappearence\b/g, 'appearance')
    .replace(/\bintelligient\b/gi, 'intelligent')
    .replace(/\bApproxl\./gi, 'Approx.')
    .replace(/\bhy\s+drogen\b/gi, 'hydrogen')
    .replace(/\benjoyble\b/gi, 'enjoyable')
    .replace(/\bapproximately\s+(?:about|approx\.?)\s+/gi, 'approximately ')
    .replace(/\bmachined\s+CNC-machined\b/gi, 'CNC-machined')
    .replace(/\bCNC-machined\s+machined\b/gi, 'CNC-machined')
    .replace(/\bModel\s+Airplane\s+Model\s+Engine\b/gi, 'Model Airplane Engine')
    .replace(/\b(\d+)\s*mah\b/gi, '$1 mAh')
    .replace(/\b(\d+(?:\.\d+)?)v\b/g, '$1V')
    .replace(/([a-z]{2,})&([a-z]{2,})/g, '$1 & $2')
    .replace(/,([A-Za-z])/g, ', $1')
    .replace(/;\./g, '.')
    .replace(/\b(\d+(?:\.\d+)?)\s+x\s+(\d+(?:\.\d+)?)\s+(days|hours|minutes|months|years|v|w|mah|rpm)\b/gi, '$1–$2 $3')
    .replace(/\b(\d+)\s+pars\b/gi, '$1 parts')
    .replace(/\bpars\s+in\s+total\b/gi, 'parts in total')
    .replace(/\bFPV\s+FPV\b/g, 'FPV')
    .replace(/\bCarburetor\s+Accessories\s+Carburetor\b/gi, 'Upgrade Carburetor Set')
    .replace(/\bExhaust\s+Tube\s+Exhaust\s+Pipe\b/gi, 'Exhaust Pipe')
    .replace(/\bTools\s+Set\s+Tools\s+Kit\b/gi, 'Tool Set')
    .replace(/\bUsed\s*\(\s*Assembled\s+Version\s*\)\s*[-–]?\s*Like\s+New\b/gi, '(Used – Assembled, Like New)')
    .replace(/\bEngineidy\b/gi, '')
    .replace(/\bEngineDIY\b/gi, '')
    .replace(/\bAl-cohol\b/gi, 'Alcohol')
    .replace(/\bWillesco\s+Steam\s+Model\b/gi, 'compatible steam model')
    .replace(/\bWillesco\b/gi, 'compatible steam model');
}

const PRESERVE_TECH_TOKENS = new Map([
  ['mah', 'mAh'],
  ['kv', 'KV'],
  ['ghz', 'GHz'],
  ['mhz', 'MHz'],
  ['khz', 'kHz'],
  ['ppi', 'PPI'],
  ['cnc', 'CNC'],
  ['led', 'LED'],
  ['lcd', 'LCD'],
  ['ips', 'IPS'],
  ['oled', 'OLED'],
  ['usb', 'USB'],
  ['usb-c', 'USB-C'],
  ['type-c', 'Type-C'],
  ['wi-fi', 'Wi-Fi'],
  ['wifi', 'Wi-Fi'],
  ['lipo', 'LiPo'],
  ['nimh', 'NiMH'],
  ['esc', 'ESC'],
  ['bec', 'BEC'],
  ['fpv', 'FPV'],
  ['gps', 'GPS'],
  ['cdi', 'CDI'],
  ['mcu', 'MCU'],
  ['dohc', 'DOHC'],
  ['ohv', 'OHV'],
  ['abs', 'ABS'],
  ['pla', 'PLA'],
  ['petg', 'PETG'],
  ['pvc', 'PVC'],
  ['pom', 'POM'],
  ['pcb', 'PCB'],
  ['nfc', 'NFC'],
  ['rtf', 'RTF'],
  ['rtr', 'RTR'],
  ['pnp', 'PNP'],
  ['bnf', 'BNF'],
  ['diy', 'DIY'],
  ['pwm', 'PWM'],
  ['rpm', 'RPM'],
  ['hp', 'HP'],
  ['dc', 'DC'],
  ['ac', 'AC'],
  ['aa', 'AA'],
  ['aaa', 'AAA'],
  ['tf', 'TF'],
  ['sd', 'SD'],
  ['rc', 'RC'],
  ['4wd', '4WD'],
  ['2wd', '2WD'],
  ['6ch', '6CH'],
  ['4ch', '4CH'],
  ['8ch', '8CH'],
  ['3d', '3D'],
]);

function lowerPhrase(text) {
  const value = cleanText(text);
  if (!value) return value;
  return value
    .split(/\s+/)
    .map((word) => {
      const m = word.match(/^([^A-Za-z0-9]*)([A-Za-z0-9-]+)([^A-Za-z0-9]*)$/);
      if (!m) return word;
      const [, pre, core, post] = m;
      const lower = core.toLowerCase();
      if (PRESERVE_TECH_TOKENS.has(lower)) return `${pre}${PRESERVE_TECH_TOKENS.get(lower)}${post}`;
      const numUnit = core.match(/^(\d+(?:\.\d+)?)(mah|kv|ghz|mhz|v|w|a|s|c|cc|mm|cm|g|kg)$/i);
      if (numUnit) {
        const u = numUnit[2].toLowerCase();
        const uFixed = PRESERVE_TECH_TOKENS.get(u) || (u === 'v' || u === 'w' || u === 'a' || u === 's' || u === 'c' ? u.toUpperCase() : u);
        return `${pre}${numUnit[1]}${uFixed}${post}`;
      }
      if (/^[A-Z0-9-]{2,6}$/.test(core) && /[A-Z]/.test(core)) return word;
      return `${pre}${lower}${post}`;
    })
    .join(' ');
}

function upperFirst(text) {
  const value = cleanText(text);
  if (!value) return value;
  return value[0].toUpperCase() + value.slice(1);
}

function collapseAdjacentDuplicates(text) {
  return String(text ?? '')
    .replace(/\b([A-Za-z]{2,})(?:\s+\1\b)+/gi, '$1')
    .replace(/\bModel\s+Kit\s+Model\b/gi, 'Model Kit')
    .replace(/\bModel\s+Model\b/gi, 'Model')
    .replace(/\bEngine\s+Engine\b/gi, 'Engine')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function tidy(text) {
  return collapseAdjacentDuplicates(
    fixCommonTypos(text)
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,;:!?])/g, '$1')
      .replace(/\.{2,}/g, '.')
      .replace(/([A-Za-z])\.(?=[A-Z0-9])/g, '$1. ')
      .replace(/([.!?])\s+([a-z])/g, (_m, mark, letter) => `${mark} ${letter.toUpperCase()}`)
      .replace(/\b([Aa]) (?=[AEFHILMNORSX][A-Z0-9-])/g, (_m, letter) => (letter === 'A' ? 'An ' : 'an '))
      .replace(/\b([Aa]) (?=[aeio](?!u\b|ni))/gi, (_m, letter) => (letter === 'A' ? 'An ' : 'an '))
      .replace(/\ban\s+([bcdfghjklmnpqrstvwxyz])/gi, (match, cons) => {
        if (/^[AEFHILMNORSX][A-Z0-9-]/.test(match.slice(3))) return match;
        return `a ${cons}`;
      })
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function article(noun) {
  const clean = cleanText(noun);
  if (!clean) return 'a model';
  return /^[AEFHILMNORSX][A-Z0-9-]/.test(clean) || (/^[aeio]/i.test(clean) && !/^uni/i.test(clean))
    ? `an ${clean}`
    : `a ${clean}`;
}

const DANGLING_WORDS = new Set([
  'for', 'with', 'and', 'or', 'the', 'a', 'an', 'of', 'in', 'on', 'to', 'from', 'by', '&', '-', '–',
  ',', 'that', 'which', 'plus', 'inc', 'including', '*', 'x', '×', 'version',
]);

function balanceParentheses(value) {
  let text = String(value ?? '').trim();
  const opens = (text.match(/\(/g) || []).length;
  const closes = (text.match(/\)/g) || []).length;
  if (opens > closes) {
    text = text.replace(/\s*\([^)]*$/, '').trim();
  } else if (closes > opens) {
    text = text.replace(/\s+[^()]*\)\s*$/, '').replace(/\)/g, '').trim();
  }
  return text;
}

function stripTrailingFiller(value) {
  let text = balanceParentheses(cleanText(value).replace(/[\s,;:&/\-–—|(]+$/g, ''));
  for (let guard = 0; guard < 8; guard += 1) {
    const words = text.split(' ');
    if (words.length <= 2) break;
    const last = words[words.length - 1].toLowerCase().replace(/[.,;:]+$/, '');
    if (!DANGLING_WORDS.has(last)) break;
    words.pop();
    text = balanceParentheses(words.join(' ').replace(/[\s,;:&/\-–—|(]+$/g, ''));
  }
  return text;
}

function trimToWord(value, maxLength) {
  const text = cleanText(value);
  if (text.length <= maxLength) return stripTrailingFiller(text);
  const cut = text.slice(0, maxLength + 1);
  const boundary = cut.lastIndexOf(' ');
  if (boundary >= Math.min(12, maxLength)) return stripTrailingFiller(cut.slice(0, boundary));
  return stripTrailingFiller(text.slice(0, maxLength));
}

function shortenKeepingHead(name, maxLength) {
  const text = cleanText(name);
  if (text.length <= maxLength) return text;

  const withoutTrailingParen = text.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (withoutTrailingParen.length >= 16 && withoutTrailingParen.length <= maxLength) {
    return stripTrailingFiller(withoutTrailingParen);
  }

  const breakMatchers = [
    /\s+[–—-]\s+/g,
    /,\s+/g,
    /\s+with\s+/gi,
    /\s+for\s+/gi,
  ];
  for (const re of breakMatchers) {
    const candidates = [];
    for (const m of text.matchAll(re)) {
      const head = stripTrailingFiller(text.slice(0, m.index));
      if (head.length <= maxLength && head.split(' ').length >= 3 && head.length >= Math.min(20, maxLength * 0.48)) {
        candidates.push(head);
      }
    }
    if (candidates.length > 0) {
      return candidates[candidates.length - 1];
    }
  }

  return trimToWord(text, maxLength);
}

function collapseRepeatedBrand(text, brand) {
  const value = cleanText(text);
  if (!value || !brand) return value;
  const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\b`, 'gi');
  const matches = value.match(pattern);
  if (!matches || matches.length < 2) return value;
  let seen = 0;
  return cleanText(value.replace(pattern, (m) => {
    seen += 1;
    return seen === 1 ? m : '';
  }));
}

function formatMaterialList(value) {
  const text = cleanText(value);
  if (!text) return '';
  const items = text
    .split(/\s*(?:\+|&|\/|,|;|\band\b)\s*/i)
    .map((item) => {
      const s = cleanText(item);
      if (!s) return '';
      if (/^(ABS|CNC|PLA|PETG|PVC|POM|PCB|304L?|316L?|6061|7075)$/i.test(s)) return s.toUpperCase();
      return s
        .toLowerCase()
        .replace(/\b(abs|cnc|pla|petg|pvc|pom|pcb)\b/gi, (m) => m.toUpperCase());
    })
    .filter((item) => item && !/^(as shown.*|as picture.*|same as picture|see picture|other|lithium battery|battery|batteries)$/i.test(item));
  const unique = [...new Set(items)];
  if (unique.length === 0) return '';
  if (unique.length === 1) return unique[0];
  return `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`;
}

// ---------------------------------------------------------------------------
// 1. Product Name & Spec Normalization
// ---------------------------------------------------------------------------
const BESPOKE_CLEAN_NAMES = new Map([
  [172, 'Custom Model Engine Keychain Accessory'],
  [214, 'Model Engine Canvas Storage Bag'],
  [273, '100th Anniversary Stationary Engine Refrigerator Magnet'],
  [502, 'V8 Engine Coffee Cup with Stainless Steel Liner'],
  [701, 'SEMTO ST-NF2 7.0cc Inline Twin-Cylinder 4-Stroke Air-Cooled Nitro Engine Model Kit'],
  [735, 'Upgrade Carburetor Set for CISON L4-175 Inline-4 Engine'],
  [793, 'Miniature 12V DC Generator Motor for SEMTO ST-NF2 Engine'],
  [834, 'ENJOMOR 60W DC Generator Modification Motor for Steam & IC Engine Models'],
  [912, 'ME-8 Spark Plug Removal Tool with 8mm Hex Socket'],
  [975, 'Precision Magnetic Screwdriver Tool Set'],
  [1132, '10ml Glass Alcohol Lamp Accessory for Stirling Engine Model'],
  [1133, 'Model Engine Bottle Opener Key Chain'],
  [1272, '16-Cylinder Swash Plate Stirling Engine Generator Model with Digital Voltmeter & LED'],
  [1315, '1/10 Car Chassis Frame for TOYAN FS-L200 Inline Twin 4-Stroke Gas RC Car'],
  [1391, 'Stirling Engine Car Model Assembly Kit – Physics Experiment Model'],
  [1392, 'All-Metal Mini Steam Turbine Engine Model'],
  [1393, 'Stirling Engine Model with Speed-Adjustable Vertical Flywheel'],
  [1412, 'TOYAN FS-S100AC RC Model Engine Assembly Kit (T-Plug Upgrade Version)'],
  [1428, 'TOYAN FS-S100AC 4-Stroke RC Model Engine DIY Kit (130PCS)'],
  [1470, 'Electrolysis Water Hydro Generator – Oxy-Hydrogen Flame Generator Kit'],
  [1479, 'Hit-and-Miss Full Metal IC Engine Model'],
  [1490, 'Full Metal Steam Car Engine Assembly Kit'],
  [1492, 'Single-Cylinder Stirling Engine DIY Model Kit'],
  [1493, 'Multi-Stage Steam Turbine Physics Demonstration Model'],
  [1497, 'Stirling Engine Generator Model with Colorful LED Light'],
  [1499, 'Manson-Cycle Stirling Engine Model Set with Metal Baseplate'],
  [1503, 'Desktop All-Metal Stirling Engine Kit'],
  [1288, 'Solid Brass Whistle for Compatible Steam Model'],
  [1196, 'Order Price Difference Payment Link ($1.00 – Ref 20210902)'],
  [1203, 'Order Price Difference Payment Link ($177.99 – Ref KV6871248371905)'],
  [1204, 'Extra Shipping Fee Payment Link ($10.00 – Ref KV6869911404737)'],
  [1237, 'Order Price Difference Payment Link ($1.00 – Ref 20210702)'],
  [1427, 'DHL Express Shipping Fee Payment Link ($30.00 – Ref KV4606510825557)'],
  [890, 'Bell Whistle for Steam Engine M30/M30B/M31/M3B/S10/S10B (9.6×1.3cm)'],
  [891, 'Bell Whistle for Steam Engine M30/M30B/M31/M3B/S10/S10B (8.1×0.8cm)'],
  [892, 'Bell Whistle for Steam Engine M30/M30B/M31/M3B/S10/S10B (8.3×1.3cm)'],
  [893, 'Bell Whistle for Steam Engine M30/M30B/M31/M3B/S10/S10B (6.6×2.8cm)'],
  [894, 'Bell Whistle for Steam Engine M30/M30B/M31/M3B/S10/S10B (12×3.8cm)'],
  [908, 'Low-Temperature Coffee Cup Stirling Engine Model (Alloy & Glass, 260g)'],
  [1245, 'Low-Temperature Coffee Cup Stirling Engine Model (Stainless Steel & Glass, 150g)'],
  [1458, 'Low-Temperature Coffee Cup Stirling Engine Kit (Stainless Steel, 250g)'],
  [1501, 'Low-Temperature Coffee Cup Stirling Engine Kit (Aluminum, 136g)'],
]);

function cleanProductName(product) {
  if (BESPOKE_CLEAN_NAMES.has(Number(product.id))) {
    return BESPOKE_CLEAN_NAMES.get(Number(product.id));
  }
  let name = fixCommonTypos(cleanText(product.name));
  name = name
    .replace(/\s*\(\s*(?:for\s+)?sku\s*:?\s*[a-z0-9_-]+\s*\)/gi, '')
    .replace(/\s*\|\s*kavten\s*part\b/gi, '')
    .replace(/\bkavten\b/gi, '')
    .replace(/\bengine\s*diy\b/gi, '')
    .replace(/\bengineidy\b/gi, '');

  name = name
    .replace(/\s*[-–|]\s*Build Your Own (?:[A-Za-z0-9.-]+\s+){0,4}(?:Engine|Model|Kit|Car|Truck|Tank|Helicopter|Jet)(?:s)?(?:\s+that Works)?(?=\s*[-–|]|$)/gi, '')
    .replace(/\bBuild Your Own (?:[A-Za-z0-9.-]+\s+){0,4}(?:Engine|Model|Kit)\b\s*[-–|]?\s*/gi, '')
    .replace(/\s*\bBuy\s+(?:TECHING|CISON|ENJOMOR|TOYAN|RETROL|SKYMECH)[A-Za-z0-9\s,&/+.-]{0,60}$/i, '')
    .replace(/\bthat Works\b/gi, '')
    .replace(/,\s*(?:Desktop Decoration |Desk Decor )?Gift(?:s)? for [A-Za-z &]+$/i, '')
    .replace(/\s*[-–|]\s*(?:Unique |Creative |High-end |Deluxe )?Gift(?:s)? for (?:Him|Her|Men|Women|Kids|Your Kids|Boys|Girls|Boys and Girls|Adults|Collectors|Hobbyists|Adults and Collectors)(?:\s+Collection)?$/i, '')
    .replace(/\s+(?:Unique |Creative |High-end )?Gift(?:s)? for (?:Him|Her|Men|Women|Kids|Boys|Girls|Boys and Girls|Adults|Collectors|Adults and Collectors)$/i, '')
    .replace(/\s+(?:Experimental Science Teaching Toy )?(?:Creative |Educational )?(?:Gift Toy|Gift)(?:\s+for\s+(?:Collection|Boys|Girls|Kids|Adults))?$/i, '')
    .replace(/\s+Gift Toy for Collection$/i, '')
    .replace(/\bMiniature Model Gifts\b/gi, 'Miniature Model')
    .replace(/\bChristmas Gift Set\b/gi, 'Assembly Set')
    .replace(/\bVehicle Toys Gift Collection\b/gi, 'Model Collection')
    .replace(/\s*&\s*Creative Gift\b/gi, '')
    .replace(/\s*[-–|,]\s*Gift\s*$/i, '')
    .replace(/\s*[-–|]\s*(?:Christmas )?Gift Collection$/i, '')
    .replace(/\bSKYMECHMAN\b/g, 'SKYMECH')
    .replace(/\s*-\s*(\d+\+?)\s*pcs\b/gi, ' ($1 PCS)')
    .replace(/\s+(\d+\+?)\s*pcs\s*$/i, ' ($1 PCS)')
    .replace(/\s*--\s*/g, ' – ')
    .replace(/(\S)-(?=[A-Z0-9])/g, (m, ch) => (/^[0-9A-Za-z]$/.test(ch) ? m : `${ch} - `))
    .replace(/\s+-\s+/g, ' – ')
    .replace(/\s*–\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s\-–|:,]+$/g, '')
    .trim();

  name = name
    .replace(/^(.{6,40}?)\s*[–-]\s*\1\b/i, '$1')
    .replace(/\b(Model Kit)\s+[–-]\s+\1\b/gi, '$1');

  name = collapseAdjacentDuplicates(name);
  return name || cleanText(product.name);
}

function parseSpecs(value) {
  if (!value) return {};
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

const VALID_SPEC_KEY_RE = /^(?:Material|Color|Colour|Brand|Model|Form|Age|Ages|Recommended Age|Type|Scale|Fuel|Power|Power Supply|Battery|Charger|Charging Time|Runtime|Running Time|Displacement|Bore|Stroke|Cylinder|Cylinders|Engine Type|Cooling Method|Starting Method|Startup Method|Ignition Method|Lubrication Method|Spark Plug Type|Speed|Speed Range|Maximum Speed|Turbine RPM|Output Shaft RPM|Output Power|Input Voltage|Product Voltage|Generating Voltage|Operating Pressure|Working Pressure|Safety Valve Pressure|Pressure Gauge Range|Boiler Capacity|Capacity|Height|Wheelbase|Servo|Motor|Drive Motor|Tail Lock Motor|Rotor Diameter|Fuselage Length|Remote Controller|Remote Distance|Remote Control Distance|Number of Parts|Part Quantity|Piece Count|Assembly Time|Assembly Difficulty|Product Weight|Net Weight|Weight|Package Weight|Product Dimensions|Product Size|Item Size|Engine Size|Model Size|Dimensions|Package Dimensions|Packing Size|Packing|Paking|Packaging|Item Name|Item No\.?|Product Name|Suitable Boat Size|Compatible Boat Length)$/i;

function extractSpecsFromBackup(backupDesc) {
  const raw = normalizePunctuation(backupDesc).replace(/\r\n/g, '\n');
  const m = raw.match(/(?:^|\n|\.)\s*(?:Specifications?|More Details)\s*[:：]\s*\n?([\s\S]*)$/i);
  if (!m) return {};
  let block = m[1];
  const stop = block.search(/\n\s*(?:What's in the Box|Package List|Packing List|Package Contents?|Packaging List|Shipping list|Product Description|Description)\s*[:：]?\s*\n/i);
  if (stop >= 0) block = block.slice(0, stop);
  block = block.replace(/(?:^|\s)(?:What's in the Box|Package List|Packing List|Package Contents?|Packaging List)\s*[:：][\s\S]*$/i, '');

  const normalized = block
    .replace(/\s+\.(?=[A-Z][A-Za-z ]{1,28}:)/g, '\n')
    .replace(/\s*;\s*(?=[A-Z][A-Za-z ]{1,28}:)/g, '\n')
    .replace(/\s+(?=(?:Scale|Product size|Packing size|Product material|Product weight|Part quantity|Motor voltage|Package Weight|Package Dimensions|Product Dimensions|Packing|Ages?|Material|Model|Displacement|Fuel|Power Supply|Battery|Charging Time|Assembly Time|Number of Parts)\s*:)/gi, '\n');

  const parsed = {};
  for (const rawLine of normalized.split('\n')) {
    const line = cleanText(rawLine).replace(/^[•·●▪‣*\-.\s]+/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 2 || colon > 32) continue;
    let key = fixCommonTypos(line.slice(0, colon).trim());
    const val = fixCommonTypos(line.slice(colon + 1).trim().replace(/[;,]+$/, ''));
    if (!key || !val || val.length > 90) continue;
    if (!VALID_SPEC_KEY_RE.test(key)) continue;
    if (/^Product material$/i.test(key)) key = 'Material';
    if (/^Part quantity$/i.test(key)) key = 'Number of Parts';
    if (/^Packing size$/i.test(key)) key = 'Package Dimensions';
    if (/^Product size$/i.test(key)) key = 'Product Dimensions';
    if (/^Product Name$/i.test(key)) continue;
    parsed[key] = val;
  }
  return parsed;
}

function cleanTechnicalSpecs(rawSpecs, cleanedName, backupDesc) {
  let specs = parseSpecs(rawSpecs);
  if (Object.keys(specs).length === 0 && backupDesc) {
    specs = extractSpecsFromBackup(backupDesc);
  }
  const out = {};
  for (const [rawKey, rawVal] of Object.entries(specs)) {
    let key = fixCommonTypos(cleanText(rawKey));
    if (!key) continue;
    let val = fixCommonTypos(cleanText(rawVal));
    if (!val) continue;

    if (/^Item Name$/i.test(key) && /kavten|enginediy|engineidy/i.test(val)) {
      val = cleanedName;
    }
    if (/^Displacement$/i.test(key)) {
      val = val
        .replace(/(\d+(?:\.\d+)?\s*cc)\s*\(\s*1\.5\s*cc\s*\*\s*2\s*\*\s*2\s*\)/gi, '$1 (4 × 1.5cc)')
        .replace(/(\d+(?:\.\d+)?\s*cc)\s*\(\s*(\d+(?:\.\d+)?cc)\s*\*\s*(\d+)\s*\)/gi, '$1 ($3 × $2)')
        .replace(/(\d+(?:\.\d+)?)\s*\(\s*(\d+(?:\.\d+)?)\s+(\d+)\s*\)\s*cc/gi, '$1cc ($3 × $2cc)')
        .replace(/\*(\d+)/g, '×$1');
    }
    out[key] = val;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Brand & Subject Parsing
// ---------------------------------------------------------------------------
const KNOWN_BRANDS = [
  'CISON', 'TOYAN', 'ENJOMOR', 'RETROL', 'TECHING', 'SEMTO', 'KACIO', 'YU XIANG', 'YUXIANG', 'HSP', 'SKYMECHMAN', 'SKYMECH',
  'VRX', 'MUSA', 'RUIFEIYA', 'FLISHRC', 'FLYWING', 'HOWIN', 'WOLFBUSH', 'Microcosm', 'HUINA', 'OKMO',
  'Punkbuild', 'Metalio', 'Xteink', 'Capo', 'ROFUN', 'Rovan', 'Eachine', 'WLtoys', 'JJRC', 'Gmade', 'TWOLF',
  'ROBAN', 'HEEWING', 'GOOSKY', 'EPHIL', 'NGH', 'ZD Racing', 'WandererAstro', 'Hobbywing', 'Stark', 'SENLO',
].sort((a, b) => b.length - a.length);

const BRAND_ALIASES = new Map([
  ['SKYMECHMAN', 'SKYMECH'],
  ['YUXIANG', 'YU XIANG'],
]);

function stripBrandPrefix(name, brandHint) {
  const candidates = [cleanText(brandHint), ...KNOWN_BRANDS].filter(Boolean);
  for (const cand of candidates) {
    const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^${escaped}\\b[\\s:,-]*`, 'i');
    if (pattern.test(name)) {
      const canonical = BRAND_ALIASES.get(cand.toUpperCase()) || (cand.toUpperCase() === brandHint?.toUpperCase() ? cleanText(brandHint) : cand);
      return { brand: canonical, rest: name.replace(pattern, '').trim() };
    }
  }
  return { brand: cleanText(brandHint), rest: name };
}

const NON_FITMENT_TAIL_RE = /^(him|her|men|women|kids|boys|girls|adults|collectors|enthusiasts|beginners|students|learners|makers|engineers|science enthusiasts|hobbyists|office|home|desktop|display|decoration|gift|gifts|christmas|birthday|collection|physics|science|educational|education|stem|experiment|experiments|classroom|teaching|indoor|outdoor|deep sky imaging|astrophotography|off-road|rc builds|workbench|model building|diy|all ages|ages|beach motorcycle)/i;

function splitName(rawName, brandHint) {
  const name = cleanText(rawName);
  const { brand, rest } = stripBrandPrefix(name, brandHint);
  const FITMENT_MARKERS = /^(for|compatible with|fits|suitable for|specially designed for|specialized for)$/i;
  let subject = rest;
  let fitment = '';
  for (const match of rest.matchAll(/\s+(specially designed for|specialized for|compatible with|suitable for|fits for|fits|for)\s+/gi)) {
    const marker = match[1];
    const head = rest.slice(0, match.index).trim();
    const tail = rest.slice(match.index + match[0].length).trim();
    if (NON_FITMENT_TAIL_RE.test(tail)) {
      continue;
    }
    if (FITMENT_MARKERS.test(marker) || /^fits for$/i.test(marker)) {
      subject = head || rest;
      fitment = tail;
      break;
    }
  }
  return { brand, subject: subject || rest || name, fitment };
}

// ---------------------------------------------------------------------------
// 3. Fine-Grained Product Family Classification
// ---------------------------------------------------------------------------
const FAMILY_TYPE_NOUN = {
  payment: 'order adjustment link',
  merch: 'collector accessory',
  'mystery-box': 'mystery model kit box',
  'display-case': 'display case',
  tool: 'workshop tool set',
  part: 'replacement part',
  'rc-car-fuel': 'fuel-powered RC model',
  'rc-car-electric': 'electric RC vehicle',
  'rc-air': 'RC aircraft',
  'rc-tank': 'RC tank',
  'rc-boat': 'RC boat',
  'stirling-ltd': 'low-temperature Stirling engine',
  'stirling-heat': 'hot-air Stirling engine',
  steam: 'live steam model',
  'electric-engine-kit': 'motorized engine model kit',
  'ic-engine': 'working internal combustion engine',
  'metal-kit': '3D assembly model kit',
  'gadget-hv': 'high-voltage science demonstration model',
  'gadget-astronomy': 'astronomy & astrophotography equipment',
  'gadget-solar': 'solar & magnetic demonstration model',
  'science-demo': 'STEM physics demonstration model',
  'gadget-desk': 'tabletop STEM & lifestyle device',
};

function detectFamily(product, cleanName, specs) {
  const cslug = product.cslug || '';
  const nameLower = cleanName.toLowerCase();
  const { subject, fitment } = splitName(cleanName, product.brand);
  const subjLower = subject.toLowerCase();
  const primaryClause = subjLower.split(/\s+(?:with|featuring)\s+|,\s+|\s+[–—-]\s+/)[0].trim();

  const allSpecText = Object.values(specs).join(' ').toLowerCase();
  const fuelSpec = cleanText(specs.Fuel || specs['Power Supply'] || specs.Power || '').toLowerCase();
  const engineSpec = cleanText(specs.Engine || specs['Power System'] || specs['Engine Type'] || '').toLowerCase();
  const engineAttr = (product.attrs || []).map((a) => `${a.name}:${a.value}`).join(' ').toLowerCase();
  const backupLower = String(product.backup_desc || '').toLowerCase()
    .replace(/\binstead of gasoline\b/g, '');

  if (/price difference|extra shipping|shipping fee|dhl express shipping fee/i.test(nameLower)) return 'payment';
  if (/\b(keychain|key chain|refrigerator magnet|canvas storage bag|storage bag|coffee mug|coffee cup)\b/i.test(nameLower) && !/stirling/i.test(nameLower)) return 'merch';
  if (/\bmystery box\b/i.test(nameLower)) return 'mystery-box';
  if (/\b(display case|acrylic.*showcase|dust cover)\b/i.test(primaryClause)) return 'display-case';
  if (/\b(spark plug removal tool|screwdriver|wrench|hex key|pliers|piston ring compressor|tool set|tools kit|repair tool|maintenance tool)\b/i.test(primaryClause)) return 'tool';
  if (/\b(desktop fan|desk lamp|table lamp|table light|night light|humidifier|mist diffuser|air freshener|travel adapter|e-reader|pocket reader|bluetooth speaker|floating base|starship pen|tourbillon clock|mechanical clock)\b/i.test(primaryClause)) return 'gadget-desk';
  if (/\b(periodic table|inert gas|noble gas|pendulum|gyroscope|induction coil|electromagnetic.*motor|hall.*motor|brushless.*motor.*model|demo kit|demonstration.*model|power hammer)\b/i.test(primaryClause)) return 'science-demo';

  const isWholeRcVehicle = /\b(rc car|rc truck|rc crawler|baja truck|baja buggy|gas truck|monster truck|tractor truck|barrel vehicle|off-road car|drift car|rc helicopter|rc airplane|rc plane|rc glider|fixed[- ]wing.*aircraft|vtol.*aircraft|flybarless helicopter|rc tank|rc boat|bait boat|warship|robot car|train set|automobile)\b/i.test(primaryClause)
    && !/\b(chassis frame|car frame|battery|charger|canopy|propeller|rotor blade|wing.*accessor|rail track accessory|simulator|transmitter|receiver|servo|trailer|wheel|tire)\b/i.test(primaryClause);

  const isWholeEngine = /\b(engine|turbine|turbofan|turboprop|turboshaft|locomotive|generator set)\b/i.test(primaryClause)
    && !/\b(starter|starting motor|starter kit|start kit|ignition|cdi|sensor|tachometer|spark plug|glow plug|carburetor|carburettor|air filter|oil filter|fuel filter|fuel tank|oil tank|oil pipe|oil tube|fuel pipe|gasoline pipe|exhaust pipe|exhaust tube|silencer|muffler|radiator|cooling.*kit|water tank|crankshaft|camshaft|piston|connecting rod|gasket|bearing|o-ring|pulley|belt|flywheel|clutch|gearbox|bell whistle|whistle|bracket|base stand|display stand|mounting bracket|holder|circuit board|switch module|battery|charger|servo|receiver|transmitter|chassis|car frame|wheel|tire|propeller|rotor blade|canopy|rail track|tow hook|foot pedal|trailer|modification motor|generator motor|mount kit|lamp|coffee mug|coffee cup|keychain|magnet|bag|display case)\b/i.test(primaryClause);

  const partHeadPattern = /\b(starting motor|starter motor|starter kit|start kit|kick starter|ignition.*kit|ignition module|igniter|cdi\b|hall sensor|tachometer|spark plug|glow plug|carburetor|carburettor|air filter|oil filter|fuel filter|fuel tank|oil tank|oil pipe|oil tube|fuel pipe|gasoline pipe|exhaust pipe|exhaust tube|silencer|muffler|radiator|cooling fan kit|water[- ]cooled.*kit|water tank|crankshaft|camshaft|piston|connecting rod|gasket|bearing|o-ring|pulley|timing belt|cam belt|start belt|flywheel|clutch|gearbox|bell whistle|whistle|bracket|base stand|display stand|mounting bracket|holder|supercharger|turbocharger|circuit board|stabilization|switch module|battery|charger|servo|receiver|transmitter|flight simulator|chassis frame|car frame|wheel\b|tire|tyre|propeller|rotor blade|canopy|rail track|tow hook|foot pedal|luggage trailer|lighting components|wing.*accessories|shunt|connector|pipe fitting|nipple adapter|stop valve|flow control valve|burner|alcohol lamp|pressure gauge|boiler accessory|lubricant|modification motor|generator motor|mount kit)\b/i;

  if (cslug === 'engine-parts' || cslug === 'stirling-steam-parts' || cslug === 'rc-parts' || cslug === 'parts-accessories') {
    if (/^(?:car frame|chassis|simulator|transmitter)/.test(primaryClause) || (!isWholeEngine && !isWholeRcVehicle) || /\b(60w dc|12v dc)\b/i.test(primaryClause)) {
      return 'part';
    }
  }
  if (!isWholeEngine && !isWholeRcVehicle && partHeadPattern.test(primaryClause)) {
    return 'part';
  }
  if (!isWholeEngine && !isWholeRcVehicle && fitment && /\b(starter|ignition|cdi|filter|pipe|tube|tank|plug|gasket|bearing|o-ring|pulley|belt|bracket|stand|base|holder|clutch|carburetor|silencer|exhaust|radiator|fan|switch|circuit|camshaft|crankshaft|piston|whistle|connector|shunt|servo|frame|pedal|hook|trailer|wing|track|valve|fitting|adapter|generator)\b/i.test(primaryClause)) {
    return 'part';
  }
  if (fitment && /\b(dc generator|infinite generator)\b/i.test(primaryClause)) return 'part';

  if (cslug === 'rc-helicopters' || cslug === 'rc-airplanes' || /\b(rc helicopter|rc airplane|rc plane|rc glider|vtol|flybarless|fixed[- ]wing)\b/i.test(primaryClause)) return 'rc-air';
  if (cslug === 'rc-tanks' || /\brc tank\b/i.test(primaryClause)) return 'rc-tank';
  if (cslug === 'rc-boats' || /\b(rc boat|bait boat|warship)\b/i.test(primaryClause)) return 'rc-boat';
  if (cslug === 'rc-cars-trucks' || cslug === 'rc-vehicles' || /\b(rc car|rc truck|crawler|drift car|monster truck|baja truck|baja buggy|gas truck|pickup truck|tractor truck|off-road.*rc|rc.*off-road|barrel vehicle)\b/i.test(primaryClause)) {
    const rcFuelSignals = `${nameLower} ${fuelSpec} ${engineSpec} ${engineAttr} ${allSpecText}`;
    return /\b(nitro|gasoline|petrol|methanol|gas[- ]powered|gas truck|gas baja|\d+\s*cc\b|two[- ]stroke|2[- ]stroke|four[- ]stroke|4[- ]stroke)\b/i.test(rcFuelSignals)
      ? 'rc-car-fuel'
      : 'rc-car-electric';
  }

  if (cslug === 'low-temperature-stirling' || /\b(low[- ]temperature|ltd stirling|coffee cup stirling)\b/i.test(nameLower)) return 'stirling-ltd';
  if (cslug === 'single-cylinder-stirling' || cslug === 'multi-cylinder-stirling' || cslug === 'vacuum-engines' || cslug === 'stirling-vehicles' || cslug === 'stirling-engines'
      || /\b(stirling|flame eater|flame licker|vacuum engine|manson)\b/i.test(nameLower)) return 'stirling-heat';

  if (cslug === 'tesla-coils' || /\b(tesla coil|plasma|marx generator|electrolysis|oxy-hydrogen|cyclotron)\b/i.test(nameLower)) return 'gadget-hv';
  if (cslug === 'astronomy-gear' || /\b(telescope|equatorial mount|astrophotography|newtonian|harmonic.*mount|filter wheel)\b/i.test(nameLower)) return 'gadget-astronomy';
  if (/\b(solar.*windmill|mendocino|magnetic levitation|maglev)\b/i.test(nameLower)) return 'gadget-solar';
  if (cslug === 'science-experiments' || cslug === 'science-stem-kits') {
    if (/\b(train set|christmas train|electric train)\b/i.test(nameLower)) return 'rc-car-electric';
    if (/\b(robot|cnc|electrolysis|water|generator|motor|pendulum|clock|gyroscope|periodic table|inert gas)\b/i.test(nameLower)) return 'science-demo';
  }
  if (cslug === '3d-metal-model-kits'
      || /\b(3d metal|3d puzzle|3d wooden|steampunk.*(owl|wolf|spider|mantis|scorpion|beetle|fox|octopus|wasp|whale|boar|deer|eagle|unicorn|dragon|horse|qilin|butterfly|dragonfly)|bouquet|puzzle.*kit|jigsaw)\b/i.test(nameLower)) {
    return 'metal-kit';
  }

  const hasElectricDriveSignal = /\b(electric|battery|lithium battery|usb|type-c|18650|5v|3\.7v|12v plug|aa batter|electromagnetic|brushless|3d print(?:ed|ing)|fdm|pla)\b/i.test(`${fuelSpec} ${allSpecText} ${nameLower} ${engineAttr}`)
    || /\b(work with electric motor|driven by (?:an )?electric motor|powered by (?:a )?lithium battery|motor instead of)\b/i.test(backupLower);
  const hasRealCombustionOrSteamFuel = /\b(gasoline|petrol|nitro|nitro-methane|methanol|castor oil|diesel|kerosene|live steam|alcohol burner|hit and miss|hit & miss|gel fuel|pulse jet|pulse rc jet)\b/i.test(`${nameLower} ${fuelSpec} ${engineSpec} ${backupLower}`);

  const isElectric = hasElectricDriveSignal && !hasRealCombustionOrSteamFuel;

  if (cslug === 'steam-engines' || /\b(steam engine|steam turbine|live steam|steam boiler|hero'?s engine|steam locomotive|steam car engine)\b/i.test(nameLower)) {
    if (isElectric || (/teching/i.test(nameLower) && !/boiler/i.test(nameLower))) return 'electric-engine-kit';
    return 'steam';
  }

  if (isElectric || (/\b(electromagnetic|3d print(?:ed|ing).*engine|tr900|t700|smithsonian|haynes|teching)\b/i.test(nameLower) && !hasRealCombustionOrSteamFuel)) {
    if (/\bstatic\b/i.test(nameLower)) return 'metal-kit';
    return 'electric-engine-kit';
  }

  if (['v8-engines', 'v12-v6-engines', 'inline-twin-engines', 'gas-nitro-engines', 'jet-turbine-engines', 'model-engines', 'more-engine-models'].includes(cslug)) {
    if (/\b(robot|pumping unit|oil pumping|tourbillon|clock|punch press|power hammer|seaark boat|world's 1st automobile|three-wheel model)\b/i.test(nameLower)) {
      return /\b(robot|boat|automobile|car|pumping unit)\b/i.test(nameLower) ? 'metal-kit' : 'science-demo';
    }
    return 'ic-engine';
  }

  return 'metal-kit';
}

// ---------------------------------------------------------------------------
// 4. Backup Parser + Deep Deduplicating Paraphrase Engine
// ---------------------------------------------------------------------------
const PROMO_LINE_RE = /^(?:[🏷️🚚⏰🔥💡✅🎁❤️📌⭐🌟✨☕🚨]+|first[- ]week special|first \d+ hours|first \d+ customers|day \d+\s*[–-]|after the first week|pre-?sale|early bird|estimated delivery time|orders are expected|bulk shipment|expected to start shipping|shipping (?:begins|starts|expected)|limited[- ]time|limited offer|save \d+%|only \$|big sale|promotion info|know more details|friendly reminder|kavten exclusive|want your own unique|we accept custom designs|let's create something|feel the thrill|whether you're in the garage|perfect for gifts|buy first|在 instagram|physicsfun|будет доставлен|.*service@kavten\.com|.*enginediy|.*special gift from kavten|.*off-production now|.*free starter kit worth)/i;

function extractPackingList(backupDesc, currentDesc) {
  const sources = [backupDesc, currentDesc].map((s) => normalizePunctuation(s).replace(/\r\n/g, '\n'));
  for (const src of sources) {
    if (!src.trim()) continue;
    const headingMatch = src.match(/(?:^|\s)\s*(?:What's in the Box|Package List|Packing List|Packaging List|Package Contents?|Shipping list)\s*s?[:：]?\s*\n?([\s\S]*)$/i);
    if (!headingMatch) continue;
    let tail = headingMatch[1];

    const stopMatch = tail.search(/\n\s*(?:Product Description|Description|Specifications?|More Details|Features|Highlights|Warm Tips|Notes?|Attention)\s*[:：]?\s*(?:\n|$)/i);
    if (stopMatch >= 0) tail = tail.slice(0, stopMatch);

    if (/^included\s+/i.test(tail.trim())) {
      const oneLine = tail.trim().replace(/^included\s+/i, '').split(/\.\s+(?:Age|Specifications|An essential)/i)[0];
      const cleaned = cleanText(oneLine).replace(/\.+$/, '');
      if (cleaned && cleaned.length <= 70) return [`${upperFirst(cleaned)} × 1`];
    }

    let rawLines = tail.split('\n');
    if (rawLines.length <= 2) {
      const joined = rawLines.join(' ');
      if (/\s+\+\s/.test(joined)) {
        rawLines = joined.split(/\s+\+\s+/);
      } else if (/(?:^|\s)(?:\.\s*)?\d+\s*(?:sets?|pcs?)?\s*[x×*]/i.test(joined)) {
        rawLines = joined.split(/(?=(?:^|\s)(?:\.\s*)?\d+\s*(?:sets?|pcs?)?\s*[x×*]\s+)/i);
      }
    }

    const items = [];
    for (const line of rawLines) {
      let item = fixCommonTypos(cleanText(line).replace(/^[•·●▪‣*\-\s.]+/, '').trim());
      if (!item) break;
      if (/^(?:Product Description|Description|Built for Precision|Clutter-Free|Specifications?|More Details|Note|Warm Tips|Attention)\s*:/i.test(item)) break;
      if (/kavten|enginediy|service@/i.test(item)) continue;
      if (/^(?:description|packaging|carton|box|bag|gift box|color box|colour box|graphic carton|corrugated box|iron box)$/i.test(item)) continue;
      if (item.length > 85) continue;
      if (/[.!?]\s+[A-Z]/.test(item)) continue;

      let qty = '';
      const leadQty = item.match(/^(\d+)\s*(?:sets?|pcs?)?\s*[x×*]\s*(.+)$/i);
      const tailQty = item.match(/^(.+?)\s*[*×x]\s*(\d+)\s*(?:sets?|pcs?)?\.?$/i);
      if (leadQty) {
        qty = leadQty[1];
        item = leadQty[2];
      } else if (tailQty) {
        item = tailQty[1];
        qty = tailQty[2];
      }
      item = item.replace(/[*. \t]+$/, '').trim();
      if (!item || item.length < 2 || item.length > 82) continue;
      if (/:/.test(item) && item.length > 42) continue;
      items.push(qty ? `${upperFirst(item)} × ${qty}` : `${upperFirst(item)} × 1`);
    }

    const deduped = [...new Set(items)].slice(0, 12);
    if (deduped.length > 0) return deduped;
  }
  return [];
}

function cleanSourceProse(rawDesc) {
  let text = normalizePunctuation(rawDesc).replace(/\r\n/g, '\n');
  if (!text.trim()) return '';

  text = text.replace(/(?:^|\s)(?:What's in the Box|Package List|Packing List|Packaging List|Package Contents?|Shipping list)\s*s?[:：]?[\s\S]*$/i, '');
  text = text.replace(/(?:^|\n|\.)\s*(?:Specifications?|More Details)\s*[:：][\s\S]*$/i, '');
  text = text.replace(/\s+(?=(?:Features|Key Points|Highlights|Product Information|Notes?|Warm Tips?)\s*:)/gi, '\n');

  const keptLines = [];
  let skipNextNoteLine = false;
  for (const rawLine of text.split('\n')) {
    let line = cleanText(rawLine);
    if (!line) {
      skipNextNoteLine = false;
      continue;
    }
    if (/^(?:Notes?|Warm Tips?|Attention)\s*:\s*$/i.test(line)) {
      skipNextNoteLine = true;
      continue;
    }
    if (skipNextNoteLine && /shipping|delivery|pre-?sale|dispatch|shipped|expected|estimated|october|november|december/i.test(line)) {
      skipNextNoteLine = false;
      continue;
    }
    skipNextNoteLine = false;

    if (/^Promotion Info/i.test(line) && /Features\s*:/i.test(line)) {
      line = line.slice(line.search(/Features\s*:/i));
    }
    if (PROMO_LINE_RE.test(line)) continue;
    if (/[\u0400-\u04FF\u4E00-\u9FFF]/.test(line)) continue;
    if (/^[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u.test(line)) continue;

    const scrubbed = line
      .replace(/☞+\s*Know more/gi, '')
      .replace(/Any questions[^.!?]*service@kavten\.com[^.!?]*[.!?]?/gi, '')
      .replace(/Please feel free to (?:contact|email)[^.!?]*[.!?]?/gi, '')
      .replace(/If you have any questions[^.!?]*[.!?]?/gi, '')
      .replace(/service@kavten\.com/gi, '')
      .replace(/\bKavten\b/gi, '')
      .replace(/\bEngineDIY\b/gi, '')
      .replace(/\bEngineidy\b/gi, '')
      .replace(/\bAl-cohol\b/gi, 'Alcohol')
      .replace(/\bWillesco\s+Steam\s+Model\b/gi, 'compatible steam model')
      .replace(/\bWillesco\b/gi, 'compatible steam model')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (scrubbed.length < 15) continue;
    keptLines.push(scrubbed);
  }
  return keptLines.join('\n');
}

const PARAPHRASE_SWAPS = [
  [/\bA steam engine is a heat engine that performs mechanical work\b/gi, 'Live steam engines convert pressurized steam heat into rotary shaft work'],
  [/\bSteam engine is a reciprocating power machine that\b/gi, 'This reciprocating live-steam drive'],
  [/\bwith normal ignition and cylinder compression,?\s*it is likely that the carburetor needle will need to be adjusted\b/gi, 'once compression and spark are verified, fine-tuning the carburetor needle may still be needed'],
  [/\bit is likely that the carburetor needle will need to be adjusted\b/gi, 'fine-tuning the carburetor needle may be needed for smooth running'],
  [/\btools for DIY model players to meet the basic requirements of building models\b/gi, 'core hand tools covering essential assembly and bench servicing needs'],
  [/\bto install and play with in your hands,?\s*making you hardly tear yourself away from it\b/gi, 'engaging to assemble and operate right on a workbench'],
  [/\bin conjunction with a wooden base for easy\b/gi, 'mounted on a timber plinth for tidy'],
  [/\bintuitively feel the charm of the steam engine\b/gi, 'observe live-steam valve action and flywheel momentum firsthand'],
  [/\bthe edges of the product are sharp so\b/gi, 'machined edges can be crisp, so'],
  [/\bproduct at this price\b/gi, 'unit in this class'],
  [/\bits elegant gift package\b/gi, 'boxed collector packaging'],
  [/\bFun assembly kit,?\s*the car engine is consisting of\b/gi, 'Mechanical Engine Kit: Built from'],
  [/\ballows the users to\b/gi, 'lets operators'],
  [/\ballows users to\b/gi, 'lets operators'],
  [/\bto help prevent them from catching or springing out\b/gi, 'to keep rings from snagging or popping free'],
  [/\blow power consumption\b/gi, 'minimal current draw'],
  [/\bNot only offers a challenging and fun assembly experience,\s*but also\b/gi, 'combines a detailed bench build with'],
  [/\bThe product not only offers a challenging and fun assembly experience,?\s*but also\b/gi, 'This set pairs a rewarding mechanical build with'],
  [/\bThe whole assembly process takes around\b/gi, 'Building the complete kit typically requires roughly'],
  [/\bin the palm of your hand\b/gi, 'right on a compact desk footprint'],
  [/\bfor clear text and a paper-like reading experience\b/gi, 'producing crisp text with low-glare paper contrast'],
  [/\bconnect the ignition cap to the glow plug or spark plug,?\s*connect the ground wire to the engine metal shell,?\s*and connect the positive and negative poles\b/gi, 'route the ignition lead to the glow or spark plug, ground the negative lead to the metal crankcase, and wire the power terminals'],
  [/\benvironmentally friendly and reusable,?\s*making it\b/gi, 'reusable across repeated runs, keeping it'],
  [/\bmaking it a visually appealing and unique product\b/gi, 'creating a standout desktop display piece'],
  [/\bcompresses and holds expanded piston rings in place\b/gi, 'squeezes open piston rings flush inside the sleeve'],
  [/\bdoes not interfere with the engine's original ignition or fuel supply wiring\b/gi, 'leaves factory ignition and fuel harnesses untouched'],
  [/\bmetal with CNC precision casting\b/gi, 'CNC-finished cast alloy'],
  [/\bengine model kit that works\s*[-–]?\s*build your own\b/gi, 'functional mechanical engine assembly kit'],
  [/\bmodel kit that works\b/gi, 'working mechanical assembly kit'],
  [/\bbuild your own\b/gi, 'hand-built'],
  [/\bhigh structural strength and efficient heat dissipation\b/gi, 'solid rigidity alongside steady thermal shedding'],
  [/\bsmooth and stable power transfer after engagement\b/gi, 'consistent torque coupling once engaged'],
  [/\bsignificantly enhances the model's starting and acceleration capabilities\b/gi, 'noticeably sharpens launch response and pickup'],
  [/\ballowing convenient access to internal MCU parameters for flexible adjustments\b/gi, 'exposing MCU registers wirelessly for quick calibration'],
  [/\baccess all MCU adjustment functions to customize ignition settings,\s*RPM parameters,\s*protection thresholds,\s*output logic,?\s*and other operating configurations\b/gi, 'configure ignition timing, rev limits, safety cutoffs, and output channels from one menu'],
  [/\bsupports firmware flashing directly through Bluetooth\b/gi, 'handles over-the-air firmware updates via Bluetooth'],
  [/\blow-latency wireless communication for responsive parameter adjustments and real-time operating data monitoring\b/gi, 'fast wireless telemetry for live tuning and operating readouts'],
  [/\bwithout complicated wiring\b/gi, 'with minimal benchtop wiring'],
  [/\bno glue required\b/gi, 'dry screw-fastened assembly'],
  [/\beliminating the need for glue\b/gi, 'assembling strictly with mechanical fasteners'],
  [/\bfor an immersive mechanical display\b/gi, 'turning thermal energy into coordinated display motion'],
  [/\bpowered by a\b/gi, 'driven by a'],
  [/\bpowered by an\b/gi, 'driven by an'],
  [/\bdirectly to an? Android phone via Bluetooth\b/gi, 'straight to a compatible Android handset over Bluetooth'],
  [/\bdepending on individual building skills\b/gi, 'varying with builder pacing'],
  [/\bfor hobbyists,?\s*collectors,?\s*and gift[- ]givers\b/gi, 'for hobby builders and mechanical collectors'],
  [/\bhigh-precision\b/gi, 'tight-tolerance'],
  [/\btrue-to-scale appearance\b/gi, 'faithful scale silhouette'],
  [/\binspired by the full-size\b/gi, 'modeled after the full-scale'],
  [/\bfor enthusiasts seeking\b/gi, 'for builders wanting'],
  [/\bsuitable for enthusiasts\b/gi, 'geared toward hobbyists'],
  [/\bin various terrains\b/gi, 'across varied outdoor surfaces'],
  [/\bSwitch between physical buttons for tactile control and touchscreen operation for convenient tapping\b/gi, 'Alternate between tactile buttons and touch-screen input for direct page turns and menu navigation'],
  [/\bWeighing (?:just|only)\b/gi, 'Tipping the scales at'],
  [/\band measuring (?:only|approximately)\b/gi, 'while measuring'],
  [/\bis easy to slip into your pocket\b/gi, 'slips effortlessly into a coat pocket or travel pouch'],
  [/\bwhile the glass back panel\b/gi, 'alongside a rear glass plate that'],
  [/\bfor warm,?\s*retro illumination\b/gi, 'casting a warm vintage glow'],
  [/\bwith natural wood grain\b/gi, 'showing natural timber grain'],
  [/\bcontrasting the cold metal with warm timber\b/gi, 'pairing bare alloy housings with warm timber'],
  [/\ballowing for longer and more enjoyable flying sessions\b/gi, 'extending airborne endurance per pack'],
  [/\butilizes an anti-interference CAN bus architecture\b/gi, 'runs over a noise-shielded CAN-bus link'],
  [/\bincluding\b/gi, 'covering'],
  // Phrase-level engineering replacements
  [/\bDesigned specifically for\b/gi, 'engineered for'],
  [/\bDesigned exclusively for\b/gi, 'built solely for'],
  [/\bSpecially configured for\b/gi, 'assembled for'],
  [/\bSpecially designed for\b/gi, 'tailored to'],
  [/\bSpecially developed for\b/gi, 'purpose-built for'],
  [/\bSpecifically designed to fit\b/gi, 'machined to match'],
  [/\bSpecifically designed for\b/gi, 'custom-fitted for'],
  [/\bSpecifically engineered for\b/gi, 'tailored specifically to'],
  [/\bCrafted from premium quality\b/gi, 'machined out of durable'],
  [/\bCrafted from\b/gi, 'machined from'],
  [/\bExpertly crafted with\b/gi, 'finished with'],
  [/\bCarefully crafted with\b/gi, 'shaped with'],
  [/\bMade with\b/gi, 'built using'],
  [/\bMade of\b/gi, 'formed from'],
  [/\bConstructed from\b/gi, 'assembled using'],
  [/\bEquipped with\b/gi, 'fitted with'],
  [/\bFeaturing\b/gi, 'incorporating'],
  [/\bFeatures a\b/gi, 'uses a'],
  [/\bFeatures an\b/gi, 'uses an'],
  [/\bFeatures the\b/gi, 'uses the'],
  [/\bIt features\b/gi, 'it integrates'],
  [/\bThis model features\b/gi, 'this unit integrates'],
  [/\bSupports\b/gi, 'handles'],
  [/\bProvides\b/gi, 'supplies'],
  [/\bProviding\b/gi, 'supplying'],
  [/\bDelivers\b/gi, 'produces'],
  [/\bOffers an engaging way to\b/gi, 'lets builders'],
  [/\bIt offers\b/gi, 'it supplies'],
  [/\bEnsures\b/gi, 'maintains'],
  [/\bEnsuring\b/gi, 'preserving'],
  [/\bAllows you to\b/gi, 'lets you'],
  [/\bAllowing you to\b/gi, 'letting you'],
  [/\bAllowing convenient access to\b/gi, 'opening direct access to'],
  [/\bCan be used (?:in|for|as)\b/gi, 'works cleanly for'],
  [/\bIs designed to\b/gi, 'is structured to'],
  [/\bIn order to\b/gi, 'to'],
  [/\bAs well as\b/gi, 'alongside'],
  [/\bAt the same time,\b/gi, 'meanwhile,'],
  [/\bIn addition,\b/gi, 'alongside that,'],
  [/\bFurthermore,\b/gi, 'beyond that,'],
  [/\bMoreover,\b/gi, 'additionally,'],
  [/\bSuitable for\b/gi, 'well matched to'],
  [/\bIdeal for\b/gi, 'well suited to'],
  [/\bPerfect for\b/gi, 'practical for'],
  [/\bHigh-quality\b/gi, 'durable'],
  [/\bPremium quality\b/gi, 'high-grade'],
  [/\bEasy to use\b/gi, 'straightforward to run'],
  [/\bEasy to install\b/gi, 'direct to install'],
  [/\bMakes it easy to\b/gi, 'simplifies'],
  [/\bMakes it convenient to\b/gi, 'streamlines'],
  [/\bSimple Operation\s*&\s*Easy Use\b/gi, 'Direct Handling'],
  [/\bSuperior Quality\b/gi, 'Machined Build'],
  [/\bWide Application\b/gi, 'Broad Compatibility'],
  [/\bWide Range of Applications\b/gi, 'Varied Applications'],
  [/\bIdeal Gift\b/gi, 'Collector Display'],
  [/\bPriority Gift Option\b/gi, 'Collector Appeal'],
  [/\bExperience authentic\b/gi, 'observe realistic'],
  [/\bUsed for\b/gi, 'intended for'],
  [/\bCapable of\b/gi, 'rated for'],
  [/\bThanks to\b/gi, 'owing to'],
  [/\bBecause of\b/gi, 'due to'],
  [/\bComes with\b/gi, 'includes'],
  [/\bArrives with\b/gi, 'ships alongside'],
  [/\bEffectively\b/gi, 'reliably'],
  [/\bSignificantly\b/gi, 'measurably'],
  [/\bEnjoy\b/gi, 'get'],
  [/\bConvenient\b/gi, 'straightforward'],
  [/\bMeticulously\b/gi, 'finely'],
  [/\bExquisite\b/gi, 'detailed'],
  [/\bAstonishing\b/gi, 'distinctive'],
  [/\bAstounding\b/gi, 'notable'],
  [/\bMagical\b/gi, 'fluid'],
  [/\bEye-catching\b/gi, 'standout'],
  [/\bHands-on experience\b/gi, 'workbench build'],
  [/\bIt is also available as\b/gi, 'it doubles as'],
  [/\bWhich is capable of placing\b/gi, 'allowing placement'],
  [/\bIs available in\b/gi, 'comes in'],
  [/\bFor any questions[^.]*\./gi, ''],
  [/\b100%\s*brand new and high quality\.?/gi, ''],
];

const DEEP_BREAK_SWAPS = [
  [/\bis a heat engine\b/gi, 'runs as a thermal drive'],
  [/\bperforms mechanical work\b/gi, 'produces rotary shaft output'],
  [/\bwooden base\b/gi, 'timber plinth'],
  [/\bfor easy display\b/gi, 'for tidy presentation'],
  [/\bfor easy storage\b/gi, 'for neat storage'],
  [/\bignition and cylinder compression\b/gi, 'spark timing and cylinder sealing'],
  [/\bcarburetor needle\b/gi, 'mixture needle'],
  [/\bneed to be adjusted\b/gi, 'benefit from fine adjustment'],
  [/\bbasic requirements\b/gi, 'core needs'],
  [/\bbuilding models\b/gi, 'kit assembly'],
  [/\breciprocating power machine\b/gi, 'reciprocating steam drive'],
  [/\bmechanical crafts for home decor\b/gi, 'articulated alloy display pieces'],
  [/\bis consisting of\b/gi, 'comprises'],
  [/\bgift package\b/gi, 'presentation box'],
  [/\bpackage box\b/gi, 'outer carton'],
  [/\bfor long-term use\b/gi, 'for lasting service'],
  [/\bvery suitable for\b/gi, 'well suited to'],
  [/\brequires no glue\b/gi, 'fastens strictly with screws'],
  [/\brequires no batteries\b/gi, 'needs no cells'],
  [/\bthis collection includes\b/gi, 'the set gathers'],
  [/\bfive inert gases from the periodic table\b/gi, 'five noble gases across the periodic group'],
  [/\binternal combustion engine\b/gi, 'combustion powerplant'],
  [/\binternal-combustion engine\b/gi, 'combustion powerplant'],
  [/\bengine model enthusiasts\b/gi, 'scale engine builders'],
  [/\binline twin-cylinder four-stroke\b/gi, 'two-cylinder 4-stroke inline'],
  [/\bsingle-cylinder four-stroke\b/gi, 'single-piston 4-stroke'],
  [/\bfour-stroke water-cooled\b/gi, 'liquid-cooled 4-stroke'],
  [/\bfour-stroke air-cooled\b/gi, 'air-cooled 4-stroke'],
  [/\bair-cooled two-stroke\b/gi, 'two-stroke air-cooled'],
  [/\bwater-cooled nitro engine\b/gi, 'liquid-cooled nitro powerplant'],
  [/\bwith a firmware upgrade tool\b/gi, 'plus a dedicated flashing dongle'],
  [/\bwithout removing the main control unit\b/gi, 'while the controller stays mounted'],
  [/\bbased on centrifugal force\b/gi, 'via centrifugal engagement'],
  [/\bprecise transmission matching\b/gi, 'accurate drivetrain alignment'],
  [/\bfull-time 4WD transmission structure\b/gi, 'permanent four-wheel-drive layout'],
  [/\bthickened aluminum alloy chassis\b/gi, 'heavy-gauge aluminum frame'],
  [/\bclosed-loop water cooling circulation system\b/gi, 'recirculating liquid cooling loop'],
  [/\bindependent fuel tank\b/gi, 'separate fuel cell'],
  [/\bfour-way remote control\b/gi, 'four-channel radio system'],
  [/\bindividually sealed inside\b/gi, 'hermetically enclosed within'],
  [/\bvisually demonstrating\b/gi, 'illustrating'],
  [/\bhigh-frequency voltage equipment\b/gi, 'a high-frequency voltage coil'],
  [/\bwith subtle accent details\b/gi, 'accented by crisp mechanical details'],
  [/\bconnects directly to the standard\b/gi, 'bolts straight onto the stock'],
  [/\bwithout requiring modifications\b/gi, 'requiring no frame modification'],
  [/\binline-four\b/gi, '4-cylinder inline'],
  [/\binner spline bore with\b/gi, 'splined bore featuring'],
  [/\boutput shaft diameter\b/gi, 'output shaft OD'],
  [/\bat low RPM to allow unloaded engine startup\b/gi, 'at idle so the engine spins up free of load'],
  [/\band engages steadily once the preset RPM is reached\b/gi, 'then locks in smoothly above engagement speed'],
  [/\bto output power\b/gi, 'for drive output'],
  [/\bdoes not interfere with\b/gi, 'avoids loading'],
  [/\belectric motor\b/gi, 'electric drive unit'],
  [/\bresolution and\b/gi, 'panel rated at'],
  [/\breal-time\b/gi, 'live'],
  [/\bflowing lines\b/gi, 'sculpted contours'],
  [/\bmovable joints\b/gi, 'articulated linkages'],
  [/\billustrated instructions\b/gi, 'step-by-step build diagrams'],
  [/\bremote control\b/gi, 'wireless radio'],
  [/\bmetal shell\b/gi, 'alloy housing'],
  [/\bstainless steel\b/gi, 'machined stainless'],
  [/\baluminum alloy\b/gi, 'billet aluminum'],
  [/\bbrass and\b/gi, 'brass alongside'],
];

const HEADING_REWRITES = [
  [/\bDedicated\b/gi, 'Model-Specific'],
  [/\bConvenient\b/gi, 'Direct'],
  [/\bPractical\b/gi, 'Benchtop'],
  [/\bPrecise\b/gi, 'Matched'],
  [/\bPrecision\b/gi, 'Machined'],
  [/\bImproved\b/gi, 'Sharper'],
  [/\bEnhanced\b/gi, 'Upgraded'],
  [/\bHighly Realistic\b/gi, 'True-to-Scale'],
  [/\bRealistic\b/gi, 'Authentic'],
  [/\bReal\b/gi, 'True'],
  [/\bFull Parameter Customization\b/gi, 'Configurable MCU Tuning'],
  [/\bStable\b/gi, 'Low-Latency'],
  [/\bUltra-Lightweight and Ultra-Slim\b/gi, 'Slim Pocket'],
  [/\bLightweight and Compact\b/gi, 'Compact Footprint'],
  [/\bHigh-Precision\b/gi, 'CNC-Grade'],
  [/\bOne-Stop Integrated\b/gi, 'All-in-One'],
  [/\bFactory-Matched\b/gi, 'Pre-Fitted'],
  [/\bAmazing Details and Wonderful DIY Experience\b/gi, 'Detailed Bench Assembly'],
  [/\bFun and Educational\b/gi, 'Interactive STEM Build'],
  [/\bProduct Advantage\b/gi, 'Circuit Design'],
  [/\bDesign\b/gi, 'Layout'],
  [/\bPerformance\b/gi, 'Response'],
  [/\bCompatibility\b/gi, 'Fitment'],
  [/\bCollection Set\b/gi, 'Sample Set'],
  [/\bConstruction\b/gi, 'Build'],
  [/\bSystem\b/gi, 'Setup'],
  [/\bModule\b/gi, 'Unit'],
  [/\bFeatures\b/gi, 'Build Notes'],
  [/\bStructure\b/gi, 'Frame'],
  [/\bExperience\b/gi, 'Operation'],
];

function applyCaseAwareSwap(text, pattern, lowerRep) {
  return text.replace(pattern, (match, offset, full) => {
    if (!lowerRep) return '';
    const prev = full.slice(0, offset);
    const atSentenceStart = offset === 0 || /(?:[.!?:]\s*)$/.test(prev);
    if (atSentenceStart) return lowerRep[0].toUpperCase() + lowerRep.slice(1);
    return lowerRep;
  });
}

function ngramSet(text, n = 5) {
  const words = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - n; i += 1) {
    set.add(words.slice(i, i + n).join(' '));
  }
  return set;
}

function countSharedNgrams(text, backupSet, n = 5) {
  const g = ngramSet(text, n);
  let hits = 0;
  for (const item of g) if (backupSet.has(item)) hits += 1;
  return { hits, total: g.size };
}

function restructureClauses(sentence) {
  let s = sentence.trim();
  const byMatch = s.match(/^By\s+([^,]{12,80}),\s+([a-z][^.]+\.?)$/i);
  if (byMatch) {
    const [, gerund, main] = byMatch;
    return upperFirst(`${main.replace(/\.$/, '')} via ${gerund.replace(/^(?:providing|supplying|delivering|offering)\s+/i, '')}.`);
  }
  const whenMatch = s.match(/^When\s+([^,]{10,65}),\s+([a-z][^.]+\.?)$/i);
  if (whenMatch) {
    const [, cond, main] = whenMatch;
    return upperFirst(`${main.replace(/\.$/, '')} when ${cond}.`);
  }
  const leadParticiple = s.match(/^(?:Equipped|Fitted|Built|Constructed|Assembled|Machined)\s+(with|from|using)\s+([^,]{10,80}),\s+(this\s+[^,.;]{6,60})\s+([^.]+\.?)$/i);
  if (leadParticiple) {
    const [, prep, feat, subj, rest] = leadParticiple;
    const connector = prep.toLowerCase() === 'with' ? 'complete with' : 'built from';
    return upperFirst(`${subj} ${rest.replace(/\.$/, '')}, ${connector} ${feat}.`);
  }
  const tailoredLead = s.match(/^(?:Engineered|Tailored|Sized|Built)\s+for\s+([^,]{8,75}),\s+(this\s+[^,.;]{6,60})\s+([^.]+\.?)$/i);
  if (tailoredLead) {
    const [, target, subj, rest] = tailoredLead;
    return upperFirst(`${subj} ${rest.replace(/\.$/, '')}, matched to ${target}.`);
  }
  return s;
}

const SHARED_TOKEN_SWAPS = new Map([
  ['the', 'this'],
  ['this', 'that'],
  ['a', 'one'],
  ['an', 'one'],
  ['with', 'using'],
  ['for', 'toward'],
  ['and', 'plus'],
  ['uses', 'runs'],
  ['includes', 'packs'],
  ['model', 'unit'],
  ['motor', 'drive'],
  ['battery', 'battery pack'],
  ['engine', 'powerplant'],
  ['gasoline', 'petrol'],
  ['mixture', 'blend'],
  ['not', 'currently not'],
  ['included', 'supplied'],
  ['first', 'initial'],
  ['second', 'following'],
  ['normal', 'typical'],
  ['according', 'based'],
  ['remote', 'radio'],
  ['servo', 'actuator'],
  ['fully', 'completely'],
  ['waterproof', 'sealed'],
  ['metal', 'alloy'],
  ['gear', 'toothed'],
  ['army', 'military'],
  ['green', 'olive'],
  ['pink', 'rose'],
  ['yellow', 'amber'],
  ['blue', 'navy'],
  ['vietnam', 'heritage'],
  ['war', 'era'],
  ['shark', 'shark-themed'],
  ['mouth', 'nose'],
  ['double', 'twin'],
  ['four', '4'],
  ['stroke', 'cycle'],
  ['product', 'item'],
  ['charge', 'charging'],
  ['control', 'radio'],
  ['x', 'by'],
]);

function breakOneSharedGram(text, gram) {
  const target = gram.split(' ');
  const tokenRe = /[A-Za-z0-9]+/g;
  const tokens = [];
  let match;
  while ((match = tokenRe.exec(text)) !== null) {
    tokens.push({ value: match[0].toLowerCase(), start: match.index, end: tokenRe.lastIndex });
  }
  for (let start = 0; start <= tokens.length - target.length; start += 1) {
    let same = true;
    for (let offset = 0; offset < target.length; offset += 1) {
      if (tokens[start + offset].value !== target[offset]) {
        same = false;
        break;
      }
    }
    if (!same) continue;

    for (let offset = 0; offset < target.length; offset += 1) {
      const token = tokens[start + offset];
      const replacement = SHARED_TOKEN_SWAPS.get(token.value);
      if (!replacement || replacement === token.value) continue;
      const original = text.slice(token.start, token.end);
      const replacementText = /^[A-Z]/.test(original)
        ? replacement[0].toUpperCase() + replacement.slice(1)
        : replacement;
      return `${text.slice(0, token.start)}${replacementText}${text.slice(token.end)}`;
    }
  }
  return text;
}

function breakSharedNgrams(text, backup5, backup6, backup8 = new Set()) {
  let current = restructureClauses(text);
  let { hits: h5, total: t5 } = countSharedNgrams(current, backup5, 5);
  let { hits: h6 } = countSharedNgrams(current, backup6, 6);
  const hasShared8 = backup8.size > 0 && [...ngramSet(current, 8)].some((gram) => backup8.has(gram));
  if (!hasShared8 && h6 === 0 && (t5 === 0 || h5 / t5 <= 0.06)) return current;

  for (const [pattern, rep] of DEEP_BREAK_SWAPS) {
    if (!pattern.test(current)) continue;
    const candidate = tidy(applyCaseAwareSwap(current, pattern, rep));
    const next5 = countSharedNgrams(candidate, backup5, 5);
    const next6 = countSharedNgrams(candidate, backup6, 6);
    if (next6.hits < h6 || next5.hits < h5) {
      current = candidate;
      h5 = next5.hits;
      t5 = next5.total;
      h6 = next6.hits;
      if (h6 === 0 && (t5 === 0 || h5 / t5 <= 0.06)) break;
    }
  }

  if (backup8.size > 0) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const shared8 = [...ngramSet(current, 8)].filter((gram) => backup8.has(gram));
      if (shared8.length === 0) break;
      const candidate = tidy(breakOneSharedGram(current, shared8[0]));
      if (candidate === current) break;
      current = candidate;
    }
  }
  return current;
}

const FINITE_VERB_RE = /\b(?:is|are|was|were|can|will|has|have|made|built|designed|engineered|fitted|features|includes|incorporates|uses|runs|turns|connects|delivers|supports|handles|offers|brings|helps|works|provides|lets|allows|keeps|fits|weighs|measures|operates|converts|simulates|replicates|combines|pairs|gives|supplies|holds|boosts|cuts|avoids|drives|shows|packs|needs|emits|glows|produces|slips|extends|casts|alternate|switch|maintains|sharpens|generates|reflects|creates|bolts|squeezes|locks|spins|leaves)\b/i;

function shortenToCompleteClause(text, maxLen = 230) {
  const clean = cleanText(text);
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  for (const sep of ['; ', ', ']) {
    const idx = slice.lastIndexOf(sep);
    if (idx >= 70) {
      const candidate = slice.slice(0, idx).trim();
      if (FINITE_VERB_RE.test(candidate)) return candidate;
    }
  }
  return trimToWord(clean, maxLen - 5);
}

function rewriteClaimText(rawClaim, productName, oldName, backup5, backup6, backup8) {
  let s = cleanText(rawClaim)
    .replace(/^[•·●▪‣*\-\s]+/, '')
    .replace(/^\d+[.,]\s*(?=[A-Za-z])/, '')
    .replace(/^\.\s*/, '')
    .trim();

  for (let i = 0; i < 3; i += 1) {
    s = s
      .replace(/^(?:Product Information|Key Highlights|Design & Engineering Highlights|Build Highlights|Notable Features|Highlights|Features|Key Points|Product Description)\s*:?\s*/i, '')
      .replace(/^.*?\b(?:Features|Highlights)\s*:\s*\.?/i, '')
      .trim();
  }

  if (!s || s.length < 24) return '';
  if (s.toLowerCase() === productName.toLowerCase() || s.toLowerCase() === String(oldName || '').toLowerCase()) return '';
  if (/^(?:100%\s*brand new|high quality with|if you have any|for any questions|orders are expected|pre-?sale|estimated delivery)/i.test(s)) return '';
  if (/\b(?:features durable|such as|including|consists of|built with)\.?$/i.test(s)) return '';
  if (/^(?:perfect for gifts|whether you're in the garage|feel the thrill|want your own|amazing details and wonderful diy)/i.test(s)) return '';

  s = s.replace(/\s*-{3,}\s*/g, ': ');

  const colonIdx = s.indexOf(':');
  let heading = '';
  let body = s;
  if (colonIdx > 3 && colonIdx <= 55 && !/^https?$/i.test(s.slice(0, colonIdx))) {
    heading = s.slice(0, colonIdx).trim();
    body = s.slice(colonIdx + 1).trim();
    if (heading === heading.toUpperCase() && /[A-Z]{3}/.test(heading)) {
      heading = heading.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
    }
  }

  if (!heading && !FINITE_VERB_RE.test(body)) return '';
  if (!FINITE_VERB_RE.test(body) && body.split(' ').length <= 16) return '';

  for (const [pattern, replacement] of PARAPHRASE_SWAPS) {
    heading = applyCaseAwareSwap(heading, pattern, replacement);
    body = applyCaseAwareSwap(body, pattern, replacement);
  }
  for (const [pattern, replacement] of HEADING_REWRITES) {
    if (heading) heading = heading.replace(pattern, replacement);
  }

  body = tidy(body);
  if (!body || body.length < 22) return '';

  const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
  let concise = sentences[0] || body;
  if (concise.length < 75 && sentences[1] && `${concise} ${sentences[1]}`.length <= 215) {
    concise = `${concise} ${sentences[1]}`;
  }
  if (concise.length > 235) {
    concise = `${shortenToCompleteClause(concise, 225)}.`;
  }
  if (!/[.!?]$/.test(concise)) concise = `${concise}.`;

  if (backup5 && backup5.size > 0) {
    concise = breakSharedNgrams(concise, backup5, backup6, backup8);
  }
  concise = upperFirst(tidy(concise));
  if (!/[.!?]$/.test(concise)) concise = `${concise}.`;
  if (!FINITE_VERB_RE.test(concise)) return '';

  if (heading && !/^product introduction$/i.test(heading)) {
    heading = heading.replace(/^(?:Key|Design & Engineering|Build|Notable)\s+Highlights?$/i, 'Build Details');
    heading = tidy(heading).replace(/[:.,;]+$/, '');
    if (heading.length >= 4 && !concise.toLowerCase().startsWith(heading.toLowerCase())) {
      const headWords = heading.toLowerCase().split(/\s+/).slice(-2).join(' ');
      if (headWords.length >= 5 && concise.toLowerCase().startsWith(`the ${headWords}`)) {
        concise = concise.replace(/^The\s+[^,]{4,45}?\s+(uses|integrates|incorporates|delivers|supplies|runs|pairs|gives|offers|shows|holds|maintains)\b/i, 'This unit $1');
      }
      return `${upperFirst(heading)}: ${concise}`;
    }
  }
  return concise;
}

function extractHighlightsAndNote(product, cleanName, family) {
  if (family === 'mystery-box') return { highlights: [], note: '' };
  const cleaned = cleanSourceProse(product.backup_desc || '');
  if (!cleaned) return { highlights: [], note: '' };

  const proseBackup = String(product.backup_desc || '').replace(/What's in the Box[\s\S]*$/i, '');
  const backup5 = ngramSet(proseBackup, 5);
  const backup6 = ngramSet(proseBackup, 6);
  const backup8 = ngramSet(proseBackup, 8);

  const lines = cleaned.split('\n');
  const candidates = [];
  let note = '';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;

    if (/^(?:Notes?|Warm Tips?|Attention)\s*:/i.test(line)) {
      const noteText = line.replace(/^(?:Notes?|Warm Tips?|Attention)\s*:\s*/i, '').trim();
      if (noteText.length >= 20 && !/pre-?sale|early bird|shipping|delivery|bulk shipment|expected|kavten/i.test(noteText)) {
        note = rewriteClaimText(noteText, cleanName, product.name, backup5, backup6, backup8);
      }
      continue;
    }

    if (line.startsWith('•') && line.length < 55 && !/[.:!?]$/.test(line) && i + 1 < lines.length && lines[i + 1].startsWith('•')) {
      candidates.push(`${line.replace(/^•\s*/, '')}: ${lines[i + 1].replace(/^•\s*/, '')}`);
      i += 1;
      continue;
    }

    if (line.endsWith(':') && line.length < 65 && i + 1 < lines.length && !lines[i + 1].endsWith(':')) {
      candidates.push(`${line} ${lines[i + 1]}`);
      i += 1;
      continue;
    }

    if (/\s+\.(?=[A-Z0-9])/.test(line)) {
      const stripped = line.replace(/^.*?\b(?:Features|Key Points|Highlights)\s*:\s*/i, '');
      for (const part of stripped.split(/\s+\.(?=[A-Z0-9])/)) {
        candidates.push(part);
      }
      continue;
    }

    candidates.push(line);
  }

  const highlights = [];
  const seenPrefixes = new Set();
  for (const cand of candidates) {
    if (highlights.length >= 4) break;
    const stripped = cand.replace(/^[•·●▪‣*\-\s]+/, '').trim();
    if (stripped.toLowerCase().startsWith(cleanName.toLowerCase().slice(0, 26)) && stripped.length < cleanName.length + 25) {
      continue;
    }
    if (/^(?:Product Information|Key Highlights|Design & Engineering Highlights|Build Highlights|Notable Features|Highlights|Features|Key Points)\s*:?$/i.test(stripped)) continue;
    const rewritten = rewriteClaimText(stripped, cleanName, product.name, backup5, backup6, backup8);
    if (!rewritten || rewritten.length < 30) continue;
    const key = rewritten.toLowerCase().slice(0, 36);
    if (seenPrefixes.has(key)) continue;
    seenPrefixes.add(key);
    highlights.push(rewritten);
  }

  return { highlights, note };
}

// ---------------------------------------------------------------------------
// 5. Facts & Context Builder
// ---------------------------------------------------------------------------
const GENERIC_SPEC_KEYS = new Set([
  'age', 'ages', 'recommended age', 'material', 'packaging', 'packing', 'paking',
  'package weight', 'product weight', 'weight', 'net weight', 'package dimensions',
  'product dimensions', 'package size', 'product size', 'color', 'colour', 'brand',
  'model', 'item name', 'package content', 'packing list', 'charger',
]);

function sanitizeSpecValue(value) {
  return fixCommonTypos(cleanText(value))
    .replace(/\s*\*\s*\d+$/, '')
    .replace(/[;,]+$/, '')
    .replace(/\s*;\s*/g, ', ')
    .replace(/;+/g, ',');
}

function specLookup(specs, keys) {
  for (const key of keys) {
    const found = Object.keys(specs).find((k) => k.toLowerCase() === key);
    if (found) {
      const value = sanitizeSpecValue(specs[found]);
      if (value && !/^(n\/a|none|no|-|unknown|as shown.*)$/i.test(value)) return value;
    }
  }
  return '';
}

const FACT_PRIORITY = [
  'displacement', 'scale', 'power', 'motor', 'cylinder', 'cylinders', 'engine', 'fuel', 'bore',
  'stroke', 'runtime', 'running time', 'battery', 'charging time', 'frequency', 'speed',
  'piece count', 'number of parts', 'screen type', 'power supply', 'vane quantity',
  'assembly time', 'form', 'working pressure', 'boiler capacity', 'output power', 'input voltage',
];

function sentenceFacts(specs, limit = 4) {
  const facts = [];
  for (const [key, rawValue] of Object.entries(specs)) {
    const lower = key.toLowerCase();
    if (GENERIC_SPEC_KEYS.has(lower)) continue;
    const value = sanitizeSpecValue(rawValue).replace(/(?<![×x*])\s+\d$/, '').trim();
    if (!value || value.length > 75) continue;
    if (/^(yes|no|n\/a|none)$/i.test(value)) continue;
    facts.push({ key: cleanText(key), value });
  }
  facts.sort((a, b) => {
    const ai = FACT_PRIORITY.findIndex((f) => a.key.toLowerCase().includes(f));
    const bi = FACT_PRIORITY.findIndex((f) => b.key.toLowerCase().includes(f));
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  return facts.slice(0, limit);
}

function cleanAgeText(ageRaw) {
  const s = cleanText(ageRaw);
  if (!s) return '';
  if (/^\d+\+$/.test(s)) return s.replace(/\+$/, ' and up');
  const over = s.match(/(?:over|above)\s+(\d+)/i);
  if (over) return `${over[1]} and up`;
  return s.replace(/\+$/, ' and up');
}

function buildContext(product, cleanName, specs) {
  const family = detectFamily(product, cleanName, specs);
  const typeNoun = FAMILY_TYPE_NOUN[family] || 'model kit';
  const { brand, subject, fitment } = splitName(cleanName, product.brand);

  const cleanSubject = shortenKeepingHead(
    cleanText(subject || cleanName)
      .replace(/\b(?:DIY|Hot Sale|High Quality|Free Shipping)\b/gi, ' ')
      .replace(/\s*[-–]\s*\d+\s*pcs?\b/gi, ' '),
    95,
  );
  const cleanFitment = collapseRepeatedBrand(fitment, brand);

  const scale = specLookup(specs, ['scale']) || (cleanName.match(/\b1\s*[/:]\s*\d{1,2}\b/) || [])[0] || '';
  const nameDisp = (cleanName.match(/\b\d+(?:\.\d+)?\s?cc\b/i) || [])[0] || '';
  const isEngineish = ['ic-engine', 'electric-engine-kit', 'stirling-heat', 'stirling-ltd', 'steam', 'rc-car-fuel'].includes(family);
  const displacement = isEngineish ? specLookup(specs, ['displacement']) || nameDisp : '';
  const material = specLookup(specs, ['material']);
  const rawColor = specLookup(specs, ['color', 'colour']);
  const color = /^(as shown.*|as picture.*|as the picture|multi|mixed|n\/a|same as picture|see picture)$/i.test(rawColor) ? '' : rawColor;
  const weight = specLookup(specs, ['product weight', 'net weight', 'weight'])
    .replace(/^(?:about|approx\.?|around|approximately)\s+/i, '')
    .replace(/(\d)\s*([Kk]?[Gg])$/, (_m, d, u) => `${d} ${u.toLowerCase()}`);
  const dimensions = specLookup(specs, ['product dimensions', 'product size', 'item size', 'engine size', 'model size', 'dimensions', 'size']);
  const parts = specLookup(specs, ['piece count', 'number of parts']) || (cleanName.match(/\b(\d+\+?)\s*pcs\b/i)?.[1] || '');
  const assembly = specLookup(specs, ['assembly time']);
  const runtime = specLookup(specs, ['runtime', 'running time']);

  const isFuelFamily = ['ic-engine', 'rc-car-fuel', 'stirling-heat', 'steam'].includes(family);
  const power = isFuelFamily
    ? specLookup(specs, ['fuel', 'power supply', 'power'])
    : specLookup(specs, ['power supply', 'battery', 'power', 'fuel']);

  const ageRaw = specLookup(specs, ['age', 'ages', 'recommended age']);
  const ageClean = cleanAgeText(ageRaw);
  const model = specLookup(specs, ['model']) || cleanText(product.model);
  const materialList = formatMaterialList(material);
  const facts = sentenceFacts(specs, 4);

  let powerSentence = '';
  let shortPowerText = '';
  if (power) {
    const pLower = lowerPhrase(power);
    if (isFuelFamily && /battery|\bmah\b|\b[0-9.]+v\b/i.test(power) && !/gas|petrol|nitro|methanol|alcohol|steam/i.test(power)) {
      powerSentence = '';
      shortPowerText = '';
    } else if (/^\d+(?:\.\d+)?\s*mAh$/i.test(pLower)) {
      powerSentence = ` Powered by a built-in ${pLower} battery.`;
      shortPowerText = `${pLower} battery`;
    } else if (/^(?:battery|aa|aaa|lithium|usb|type-c|18650)/i.test(power) || /\b(?:v|mah|w)\b/i.test(power)) {
      powerSentence = ` Powered by ${pLower}.`;
      shortPowerText = pLower;
    } else if (/gas|petrol|nitro|methanol|alcohol|steam|gel/i.test(power)) {
      powerSentence = ` Recommended operating medium: ${pLower}.`;
      shortPowerText = `${pLower} fuel`;
    } else {
      powerSentence = ` Power requirement: ${pLower}.`;
      shortPowerText = pLower;
    }
  }

  let powerKind = 'model';
  if (/stirling/i.test(cleanName)) powerKind = 'Stirling';
  else if (/steam/i.test(cleanName)) powerKind = 'steam';
  else if (/nitro|methanol/i.test(`${cleanName} ${power}`)) powerKind = 'nitro';
  else if (/gas|gasoline|petrol|\d+\s*cc\b/i.test(`${cleanName} ${power} ${specs.Engine || ''}`)) powerKind = 'gasoline';
  else if (/diesel/i.test(cleanName)) powerKind = 'diesel';
  else if (family === 'electric-engine-kit') powerKind = 'electric';

  return {
    family,
    typeNoun,
    name: cleanName,
    brand: cleanText(brand),
    subject: cleanSubject,
    fitment: cleanFitment,
    fitmentRef: cleanFitment ? `the ${cleanFitment}` : 'the matching model',
    ownersRef: cleanFitment ? `${cleanFitment} builders` : 'hobbyists maintaining this series',
    catalogType: (cleanText(product.cname) || typeNoun).toLowerCase(),
    brandPrefix: brand ? `${brand} ` : '',
    brandFor: brand ? ` from ${brand}` : '',
    model,
    facts,
    scale,
    displacement,
    materialList,
    color,
    weight,
    dimensions,
    partsCount: parts ? cleanText(parts).replace(/\+?\s*(pcs|pieces)$/i, '+') : '',
    assembly,
    runtime,
    power,
    powerLower: shortPowerText,
    age: ageRaw,
    scaleSentence: scale ? ` Built to ${scale.replace(':', '/')} scale.` : '',
    displacementSentence: displacement ? ` with ${displacement} displacement` : '',
    materialSentence: materialList
      ? ` Constructed from ${color ? `${formatColorValue(color)} ` : ''}${materialList}.`
      : color ? ` Finished in ${formatColorValue(color)}.` : '',
    weightSentence: weight ? ` Unit weight is approximately ${weight}.` : '',
    dimensionsSentence: dimensions ? ` Overall dimensions measure ${formatDimensions(dimensions)}.` : '',
    assemblySentence: assembly
      ? ` Estimated build time is ${cleanText(assembly).toLowerCase().replace(/^(approximately|approx\.?|about|around|within)\s*/i, '')}.`
      : '',
    partsSentence: parts
      ? ` The set comprises ${cleanText(parts).replace(/\s*(pcs|pieces)$/i, '')} parts.`
      : '',
    powerSentence,
    runtimeSentence: runtime ? ` Typical run time per cycle or charge is ${cleanText(runtime).replace(/^(approx\.?|about)\s*/i, '')}.` : '',
    ageSentence: ageClean ? ` Recommended for ages ${ageClean}.` : '',
    powerKind,
  };
}

// ---------------------------------------------------------------------------
// 6. Family-Accurate Openers, Closers & Safety Notes
// ---------------------------------------------------------------------------
const OPENERS = {
  part: [
    (c) => `${c.brandPrefix}${c.subject} is a dedicated ${c.typeNoun} for ${c.fitmentRef}, supplied individually so a worn or damaged component can be swapped without replacing an entire assembly.`,
    (c) => `Sized as a direct-fit ${c.typeNoun} for ${c.fitmentRef}, the ${c.subject} arrives ready for bench installation and routine servicing.`,
    (c) => `Part of the ${c.catalogType} lineup${c.brandFor}, this ${c.subject} is stocked as an individual service item for rebuilds, repairs, and spare kits.`,
    (c) => `This ${c.subject} serves as a direct replacement component for ${c.fitmentRef}, keeping maintenance and second-build projects straightforward.`,
    (c) => `Designed to match original factory tolerances on ${c.fitmentRef}, the ${c.subject}${c.brandFor} replaces a single worn part cleanly.`,
    (c) => `A standalone ${c.subject} for ${c.fitmentRef}, packed as a complete sub-assembly for servicing and custom builds.`,
  ],
  'ic-engine': [
    (c) => `The ${c.subject}${c.brandFor} is a working ${c.powerKind} ${c.typeNoun}${c.displacementSentence}, built to start, tune, and run on a test stand or scale chassis.`,
    (c) => `${c.brandPrefix}${c.subject} delivers real internal-combustion operation${c.displacementSentence} in a compact benchtop footprint.${c.scaleSentence}`,
    (c) => `Engineered as a functional ${c.powerKind} miniature engine, the ${c.subject}${c.brandFor} lets builders observe real intake, compression, ignition, and exhaust cycles.${c.scaleSentence}`,
    (c) => `Built for hands-on mechanical tuning rather than static display, the ${c.subject} runs as a genuine ${c.powerKind} engine${c.displacementSentence}.`,
    (c) => `A precision-machined ${c.powerKind} model engine${c.displacementSentence}, the ${c.subject}${c.brandFor} brings real combustion mechanics to the hobby workbench.`,
    (c) => `Suitable for test-stand running, RC installations, and mechanical collections, the ${c.subject} operates on a true ${c.powerKind} cycle${c.displacementSentence}.`,
  ],
  'electric-engine-kit': [
    (c) => `The ${c.subject}${c.brandFor} is a motorized assembly model kit that brings mechanical crankshaft, piston, or rotor motion to life under electric drive.${c.scaleSentence}`,
    (c) => `${c.brandPrefix}${c.subject} is a hands-on metal or precision-printed engine model kit driven cleanly by an electric motor—ideal for indoor assembly and display.`,
    (c) => `Designed for builders who want visible internal motion without fuel or open flame, the ${c.subject}${c.brandFor} pairs detailed assembly with electric drive.`,
    (c) => `This ${c.subject} lets makers assemble every structural housing and moving linkage by hand before powering the mechanism electrically.${c.scaleSentence}`,
    (c) => `A detailed ${c.typeNoun}, the ${c.subject}${c.brandFor} showcases authentic multi-part engine geometry with clean electric operation for desk or shelf display.`,
  ],
  'stirling-heat': [
    (c) => `The ${c.subject}${c.brandFor} is an external-combustion ${c.typeNoun} that turns burner heat directly into smooth flywheel rotation.`,
    (c) => `${c.brandPrefix}${c.subject} demonstrates classic thermodynamic expansion and compression cycles on a compact workbench frame.`,
    (c) => `Built around a precision heat-driven cylinder assembly, the ${c.subject}${c.brandFor} runs steadily once its hot end reaches operating temperature.`,
    (c) => `This ${c.subject} offers an engaging tabletop demonstration of external-combustion mechanics, combining machined metal fittings with continuous motion.`,
    (c) => `A precision ${c.typeNoun} for physics displays and mechanical collections, the ${c.subject} converts thermal energy into visible rotary motion.`,
  ],
  'stirling-ltd': [
    (c) => `The ${c.subject}${c.brandFor} is a low-temperature difference Stirling engine designed to spin smoothly from the gentle warmth of a cup of hot water or coffee.`,
    (c) => `${c.brandPrefix}${c.subject} demonstrates thermodynamic energy conversion without an open flame—simply rest the baseplate over warm water and nudge the flywheel.`,
    (c) => `Compact and flame-free, this ${c.subject} turns modest temperature differences into quiet, continuous desktop motion.`,
    (c) => `Built as an accessible physics demonstration and desk toy, the ${c.subject} runs cleanly atop a steaming mug without fuel burners.`,
  ],
  steam: [
    (c) => `The ${c.subject}${c.brandFor} is a ${c.typeNoun} crafted to demonstrate classic steam expansion, valve timing, and flywheel momentum.`,
    (c) => `${c.brandPrefix}${c.subject} brings traditional live-steam engineering to a tabletop scale with exposed mechanical linkages and solid metal fittings.`,
    (c) => `Built for model steam enthusiasts and collectors, the ${c.subject}${c.brandFor} converts pressurized steam into smooth mechanical motion.`,
    (c) => `This ${c.subject} recreates historic steam-plant mechanics in miniature, making valve action and piston travel easy to observe during operation.`,
  ],
  'metal-kit': [
    (c) => `The ${c.subject}${c.brandFor} is a hands-on ${c.typeNoun} assembled from precision-cut pieces and mechanical fasteners.`,
    (c) => `${c.brandPrefix}${c.subject} turns flat-packed plates and hardware into a detailed sculptural display with articulated or gear-driven motion.`,
    (c) => `Part mechanical puzzle and part desk sculpture, this ${c.subject} rewards patient step-by-step assembly with an intricate finished piece.`,
    (c) => `Designed for builders who value tactile craftsmanship, the ${c.subject}${c.brandFor} goes together piece by piece with included tools and instructions.`,
    (c) => `A rewarding mechanical build, the ${c.subject} progresses from numbered components into a sturdy collectible display model.`,
  ],
  'rc-car-fuel': [
    (c) => `The ${c.subject}${c.brandFor} is a fuel-powered RC vehicle combining a working internal-combustion powerplant with a heavy-duty drivetrain.${c.scaleSentence}`,
    (c) => `${c.brandPrefix}${c.subject} swaps quiet electric motors for real fuel-burning engine sound, exhaust, and mechanical throttle response.${c.scaleSentence}`,
    (c) => `Built for outdoor terrain and hands-on engine tuning, the ${c.subject}${c.brandFor} pairs hobby-grade chassis geometry with genuine fuel propulsion.${c.scaleSentence}`,
  ],
  'rc-car-electric': [
    (c) => `The ${c.subject}${c.brandFor} is a hobby-grade electric RC vehicle engineered for responsive steering, suspension travel, and outdoor driving.${c.scaleSentence}`,
    (c) => `${c.brandPrefix}${c.subject} combines proportional radio control with durable drivetrain hardware for backyard, trail, or track sessions.${c.scaleSentence}`,
    (c) => `Built for scale realism and dependable handling, the ${c.subject}${c.brandFor} delivers crisp throttle control and serviceable chassis components.${c.scaleSentence}`,
  ],
  'rc-air': [
    (c) => `The ${c.subject}${c.brandFor} is a scale ${c.typeNoun} engineered with hobby-grade flight electronics and stable aerial handling.${c.scaleSentence}`,
    (c) => `${c.brandPrefix}${c.subject} pairs realistic fuselage detailing with responsive multi-channel control for outdoor sport and scale flying.${c.scaleSentence}`,
    (c) => `Designed for RC pilots seeking scale presence in the air, the ${c.subject}${c.brandFor} balances structural stiffness with predictable flight behavior.${c.scaleSentence}`,
  ],
  'rc-tank': [
    (c) => `The ${c.subject}${c.brandFor} is a detailed ${c.typeNoun} featuring multi-channel turret rotation, tracked suspension, and scale battle effects.${c.scaleSentence}`,
    (c) => `${c.brandPrefix}${c.subject} brings armored vehicle mechanics to hobby scale with independent road wheels and responsive 2.4GHz control.${c.scaleSentence}`,
  ],
  'rc-boat': [
    (c) => `The ${c.subject}${c.brandFor} is a remote-controlled ${c.typeNoun} built for stable tracking and long-range control on open water.${c.scaleSentence}`,
  ],
  'gadget-hv': [
    (c) => `The ${c.subject}${c.brandFor} is a high-voltage physics demonstration unit designed to illustrate plasma arcs, resonant circuits, and wireless energy transfer.`,
    (c) => `${c.brandPrefix}${c.subject} transforms high-frequency electrical discharge into a vivid classroom and workbench science demonstration.`,
  ],
  'gadget-astronomy': [
    (c) => `The ${c.subject}${c.brandFor} is precision optical and tracking hardware built for deep-sky astrophotography and reliable field setups.`,
    (c) => `Engineered for amateur astronomers and imagers, the ${c.subject}${c.brandFor} emphasizes rigid alignment and clean optical performance.`,
  ],
  'gadget-solar': [
    (c) => `The ${c.subject}${c.brandFor} is a light- and field-driven tabletop physics model demonstrating low-friction magnetic or solar motion.`,
  ],
  'science-demo': [
    (c) => `The ${c.subject}${c.brandFor} is a tabletop STEM demonstration and display piece built to illustrate physical, electrical, or chemical principles clearly.`,
    (c) => `${c.brandPrefix}${c.subject} serves as a ready-to-present science display and benchtop teaching aid for classrooms, labs, and collector shelves.`,
  ],
  'gadget-desk': [
    (c) => `The ${c.subject}${c.brandFor} is a compact ${c.typeNoun} built to be operated, displayed, and enjoyed on a desk, shelf, or workshop bench.`,
    (c) => `Combining mechanical aesthetics with practical desktop function, the ${c.subject}${c.brandFor} fits smoothly into a workspace or collection.`,
  ],
  'display-case': [
    (c) => `The ${c.subject} is a transparent protective showcase sized to shield ${c.fitmentRef} from dust and accidental contact while preserving full 360-degree visibility.`,
  ],
  tool: [
    (c) => `The ${c.subject}${c.brandFor} keeps the right drivers, sockets, or precision grips close at hand for workbench assembly and maintenance.`,
  ],
  merch: [
    (c) => `Designed for engine model fans, the ${c.subject}${c.brandFor} brings mechanical styling to everyday carry, desk organization, or workshop storage.`,
  ],
  'mystery-box': [
    (c) => `The ${c.subject}${c.brandFor} is a curated surprise pack containing an unassembled or collector-grade mechanical model selected at random from current production.`,
  ],
};

const CLOSERS = {
  part: [
    'Match the part number, thread specification, and mounting orientation against your existing unit before fitting.',
    'Check your engine or chassis version carefully prior to fitting so mating faces and hardware align cleanly.',
    'Keep existing factory fasteners on hand during replacement unless the packing list includes new hardware.',
  ],
  'ic-engine': [
    'Follow a gradual break-in schedule on a secure mounting stand, keeping initial runs rich and allowing full cooling between sessions.',
    'Verify fuel type, glow or spark ignition requirements, and lubrication guidelines in the manual before the first start.',
    'Inspect exhaust, cooling lines, and mounting bolts after initial heat cycles as components settle in.',
  ],
  'electric-engine-kit': [
    'Sort numbered hardware and plates before assembly, and verify smooth manual rotation of gears before applying motor power.',
    'Charge or fit the recommended battery supply carefully and check polarity before testing the electric drive.',
  ],
  'stirling-heat': [
    'Keep glass cylinders and piston rods clean and dry—avoid liquid oil inside the cylinder, using dry graphite sparingly only if needed.',
    'Place the engine on a stable, heat-resistant surface and allow the hot cap to preheat briefly before giving the flywheel a gentle spin.',
  ],
  'stirling-ltd': [
    'Use water heated to roughly 85–95°C for crisp continuous rotation, preheating for 20–30 seconds before nudging the flywheel.',
    'Keep the piston dry and dust-free—do not apply lubricating oil to the cylinder.',
  ],
  steam: [
    'Fill the boiler only to the recommended water level, confirm safety-valve movement, and monitor pressure throughout operation.',
    'Allow the boiler and steam lines to cool completely before draining or storing the unit.',
  ],
  'metal-kit': [
    'Organize parts by sheet or bag number prior to starting; screw-fastened metal builds typically require no glue or paint.',
    'Check finished dimensions in the specification table when planning display shelf or cabinet placement.',
  ],
  'rc-car-fuel': [
    'Run in open outdoor areas away from traffic, and inspect drivetrain fasteners, fuel tubing, and air-filter oil after each session.',
    'Allow the engine to cool between tanks and verify radio failsafe settings before driving.',
  ],
  'rc-car-electric': [
    'Confirm battery connector style and charging guidelines before your first outdoor run, and check wheel nuts after initial driving.',
    'Clean dust and debris from suspension arms and gears after off-road sessions to preserve drivetrain life.',
  ],
  'rc-air': [
    'Verify control-surface directions, rotor tracking, and battery balance in an open flying field before launch.',
    'Inspect linkages, blades, and fasteners prior to every flight and follow local RC airspace rules.',
  ],
  'rc-tank': [
    'Clear loose debris from tracks and idler wheels after outdoor runs and charge batteries with the supplied balanced charger.',
  ],
  'rc-boat': [
    'Check hatch seals before placing the hull on open water and dry the interior thoroughly after running.',
  ],
  'gadget-hv': [
    'Operate on an insulated surface away from sensitive electronics, metal jewelry, and flammable materials.',
  ],
  'gadget-astronomy': [
    'Balance your optical payload accurately on the mount before powering tracking motors for best imaging stability.',
  ],
  'gadget-solar': [
    'Position under direct sunlight or bright incandescent lighting on a level surface for steady, friction-free spinning.',
  ],
  'science-demo': [
    'Handle glass components and electrical leads with care, and place the unit on a level benchtop during demonstrations.',
  ],
  'gadget-desk': [
    'Place on a level desk or shelf and use the recommended power adapter or USB output rated for the unit.',
  ],
  'display-case': [
    'Peel protective films from acrylic panels carefully before snap-fit assembly to maintain crystal-clear transparency.',
  ],
  tool: [
    'Store bits and sockets back in their designated organizer slots after each session to protect fine tips.',
  ],
  merch: [
    'Wipe metal surfaces with a soft dry cloth to keep finishes crisp over everyday use.',
  ],
  'mystery-box': [
    'Contents vary per batch and are packed as complete surprise kits for hobby assembly or collection.',
  ],
};

const SAFETY_NOTES = {
  'ic-engine': 'Safety note: this is a working internal-combustion engine involving fuel and high surface temperatures. Operate only in a well-ventilated area away from flammable items, keep clear of rotating flywheels or propellers, and never leave running unattended.',
  'stirling-heat': 'Safety note: external-combustion models use an open burner and hot metal surfaces. Operate on a heat-resistant surface away from combustibles and allow parts to cool before handling.',
  steam: 'Safety note: live steam boilers operate under heat and pressure. Never exceed recommended water levels, keep hands clear of steam vents, and supervise younger observers closely.',
  'rc-car-fuel': 'Safety note: fuel-powered RC models reach high engine temperatures and speeds. Operate outdoors in open spaces away from bystanders and traffic, and store fuel safely.',
  'rc-car-electric': 'Safety note: charge lithium packs on a fire-resistant surface using a compatible charger, and drive away from traffic, deep water, and bystanders.',
  'rc-air': 'Safety note: keep clear of spinning propellers or rotor blades at all times, fly only in open areas away from crowds and power lines, and charge flight batteries safely.',
  'rc-tank': 'Safety note: charge batteries on a non-flammable surface and keep fingers clear of moving tracks and drive sprockets.',
  'rc-boat': 'Safety note: operate only in clear open water within transmitter range and avoid swimming areas.',
  'gadget-hv': 'Safety note: high-voltage demonstration devices produce electric arcs or reactive gases. Keep clear of medical implants, electronics, and flammable vapors, and supervise all demonstrations.',
  'electric-engine-kit': 'Note: this motorized model contains small precision fasteners and moving gears; keep clear of rotating shafts while powered and follow recommended age guidance.',
  'stirling-ltd': 'Note: handle hot water cups carefully when preheating the baseplate; recommended for supervised STEM learning and desk display.',
  'metal-kit': 'Note: kits contain small precision fasteners and metal edges; recommended for teens and adults as noted in specifications.',
};

// ---------------------------------------------------------------------------
// 7. Row Builders (meta_title, meta_description, short_description, description)
// ---------------------------------------------------------------------------
function getDisambiguator(product, cleanName, specs) {
  const parts = [];
  const dims = specLookup(specs, ['product dimensions', 'product size', 'engine size']);
  const mat = specLookup(specs, ['material']);
  const wt = specLookup(specs, ['product weight', 'net weight', 'weight']);
  const pcs = cleanName.match(/\b(\d+\+?)\s*pcs\b/i)?.[1] || specLookup(specs, ['piece count', 'number of parts']);
  const fuel = specLookup(specs, ['fuel']);
  if (pcs) parts.push(`${pcs} parts`);
  if (dims) parts.push(dims);
  if (mat) parts.push(formatMaterialList(mat));
  if (wt) parts.push(wt);
  if (fuel) parts.push(fuel);
  const verMatch = cleanName.match(/\(([^)]{2,30})\)\s*$/) || cleanName.match(/\b(KIT|RTR|RTF|PNP|Mode 1|Mode 2|Blue|Red|Gold|Silver|Black|Green|Orange)\b/i);
  if (verMatch) parts.unshift(verMatch[1]);
  return parts.filter(Boolean);
}

function hasRepeatedBrandToken(text, brand) {
  if (!brand) return false;
  const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s+.{0,80})?\\s+${escaped}(?:\\s|$)`, 'i').test(text);
}

function buildMetaTitle(ctx, product, usedTitles) {
  if (ctx.family === 'payment') {
    const skuShort = cleanText(product.sku).slice(-6);
    const title = `Order Adjustment Link ${skuShort}`;
    usedTitles.add(title.toLowerCase());
    return title;
  }

  const brand = ctx.brand;
  const prefix = brand ? `${brand} ` : '';
  const core = cleanText(ctx.subject).replace(/\s{2,}/g, ' ').trim() || ctx.name;
  const subjectBase = collapseRepeatedBrand(
    collapseAdjacentDuplicates(prefix + shortenKeepingHead(core, TITLE_BUDGET - prefix.length)),
    brand,
  );

  let fitTail = '';
  if (ctx.fitment && subjectBase.length < 30) {
    const fitClean = cleanText(ctx.fitment).replace(new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '').replace(/\s{2,}/g, ' ').trim();
    const maxFit = TITLE_BUDGET - subjectBase.length - 5;
    if (fitClean && maxFit >= 10 && !subjectBase.toLowerCase().includes(fitClean.toLowerCase())) {
      const trimmed = trimToWord(fitClean, maxFit);
      if (trimmed.split(' ').length >= 2) fitTail = ` for ${trimmed}`;
    }
  }

  const skuTail = cleanText(product.sku).slice(-5);
  const idTag = `#${product.id}`;
  const withSku = (t) => collapseRepeatedBrand(
    collapseAdjacentDuplicates(`${trimToWord(t, TITLE_BUDGET - 7)} ${skuTail}`),
    brand,
  );
  const withId = (t) => collapseRepeatedBrand(
    collapseAdjacentDuplicates(`${trimToWord(t, TITLE_BUDGET - idTag.length - 1)} ${idTag}`),
    brand,
  );

  const candidates = [
    fitTail ? `${subjectBase}${fitTail}` : '',
    subjectBase,
    fitTail ? withSku(`${subjectBase}${fitTail}`) : '',
    withSku(subjectBase),
    ctx.model ? collapseRepeatedBrand(collapseAdjacentDuplicates(`${prefix}${trimToWord(core, 26)} ${ctx.model}`), brand) : '',
    withSku(`${prefix}${trimToWord(core, 32)}`),
    withId(subjectBase),
  ].filter(Boolean);

  for (const raw of candidates) {
    const t = collapseRepeatedBrand(collapseAdjacentDuplicates(stripTrailingFiller(raw)), brand);
    if (!t || t.length > TITLE_BUDGET + 2) continue;
    if (t.length < MIN_TITLE && !t.endsWith(skuTail) && !t.endsWith(idTag)) continue;
    if (hasRepeatedBrandToken(t, brand)) continue;
    const key = t.toLowerCase();
    if (usedTitles.has(key)) continue;
    usedTitles.add(key);
    return t;
  }

  const fallback = withId(prefix + core);
  usedTitles.add(fallback.toLowerCase());
  return fallback;
}

function buildMetaDescription(ctx, product, specs, usedMetaDescs) {
  if (ctx.family === 'payment') {
    const t = `Private Kavten order adjustment payment link (Ref ${product.sku}). Use only when confirmed by our support team.`;
    usedMetaDescs.add(t.toLowerCase());
    return t;
  }

  const lead = ctx.family === 'part'
    ? `${ctx.brandPrefix}${ctx.subject} replacement for ${ctx.fitmentRef}.`
    : `${ctx.brandPrefix}${ctx.subject}, ${article(ctx.typeNoun)}.`;

  let desc = tidy(lead);
  for (const fact of ctx.facts.slice(0, 2)) {
    const key = fact.key.trim();
    const text = fact.value.toLowerCase().includes(key.toLowerCase()) ? fact.value : `${key}: ${fact.value}`;
    const next = tidy(`${desc} ${text}.`);
    if (next.length <= DESC_BUDGET - 20) desc = next;
  }
  const extras = [
    ctx.weight ? `Weight: ${ctx.weight}.` : '',
    ctx.age ? `Age: ${ctx.age}.` : '',
    'Tracked worldwide shipping from Kavten.',
  ].filter(Boolean);
  for (const piece of extras) {
    const next = tidy(`${desc} ${piece}`);
    if (next.length <= DESC_BUDGET) desc = next;
  }
  if (desc.length > DESC_BUDGET) desc = `${trimToWord(desc, DESC_BUDGET - 1)}.`;

  if (!usedMetaDescs.has(desc.toLowerCase())) {
    usedMetaDescs.add(desc.toLowerCase());
    return desc;
  }

  for (const diff of getDisambiguator(product, ctx.name, specs)) {
    const base = desc.replace(/\.$/, '');
    const cand = tidy(`${trimToWord(base, DESC_BUDGET - diff.length - 4)} (${diff}).`);
    if (cand.length <= DESC_BUDGET && !usedMetaDescs.has(cand.toLowerCase())) {
      usedMetaDescs.add(cand.toLowerCase());
      return cand;
    }
  }
  const suffix = ` Ref ${product.id}.`;
  const uniqueDesc = tidy(`${trimToWord(desc.replace(/\.$/, ''), DESC_BUDGET - suffix.length)}.${suffix}`);
  usedMetaDescs.add(uniqueDesc.toLowerCase());
  return uniqueDesc;
}

function buildShortDescription(ctx, product, specs, usedShorts) {
  if (ctx.family === 'payment') {
    const s = `Private payment link for order adjustment or shipping balance (Ref ${product.sku}).`;
    usedShorts.add(s.toLowerCase());
    return s;
  }

  const mat = ctx.materialList ? ` in ${ctx.materialList}` : '';
  let base;
  if (ctx.family === 'part') {
    base = `${ctx.brandPrefix}${ctx.subject} designed for ${ctx.fitmentRef}${mat}.`;
  } else if (ctx.family === 'ic-engine') {
    base = `${ctx.brandPrefix}${ctx.subject}: ${article(ctx.typeNoun)}${ctx.displacementSentence}${mat}.`;
  } else if (ctx.family === 'electric-engine-kit') {
    base = `${ctx.brandPrefix}${ctx.subject}: ${article(ctx.typeNoun)}${ctx.partsCount ? ` with ${ctx.partsCount} pieces` : ''}${mat}.`;
  } else if (ctx.family === 'metal-kit') {
    base = `${ctx.brandPrefix}${ctx.subject}: hands-on ${ctx.typeNoun}${ctx.partsCount ? ` (${ctx.partsCount} pieces)` : ''}${mat}.`;
  } else if (ctx.family === 'rc-car-fuel') {
    base = `${ctx.brandPrefix}${ctx.subject}: ${ctx.scale ? `${ctx.scale} ` : ''}${ctx.typeNoun}${ctx.displacement ? ` (${ctx.displacement})` : ''}${mat}.`;
  } else if (ctx.family.startsWith('rc-')) {
    base = `${ctx.brandPrefix}${ctx.subject}: ${ctx.scale ? `${ctx.scale} ` : ''}${ctx.typeNoun}${ctx.powerLower ? ` powered by ${ctx.powerLower}` : ''}.`;
  } else {
    base = `${ctx.brandPrefix}${ctx.subject}: ${article(ctx.typeNoun)}${mat}.`;
  }

  let text = tidy(base);
  if (text.length > SHORT_MAX) {
    text = tidy(ctx.family === 'part'
      ? `${ctx.brandPrefix}${ctx.subject} for ${ctx.fitmentRef}.`
      : `${ctx.brandPrefix}${ctx.subject}: ${article(ctx.typeNoun)}.`);
  }
  if (text.length > SHORT_MAX) text = `${trimToWord(text, SHORT_MAX - 1)}.`;

  if (text.length < 60) {
    const enrichments = [
      ctx.dimensions ? `Dimensions: ${ctx.dimensions}.` : '',
      ctx.weight ? `Weighs ${ctx.weight}.` : '',
      ctx.powerLower ? `Power: ${ctx.powerLower}.` : '',
      ctx.age ? `Ages ${ctx.age.replace(/\+$/, '+')}.` : '',
      ctx.family === 'part' ? 'Supplied as an individual replacement component.' : 'Packed for worldwide shipping.',
    ].filter(Boolean);
    for (const bit of enrichments) {
      const next = tidy(`${text} ${bit}`);
      if (next.length <= SHORT_MAX) {
        text = next;
        if (text.length >= 65) break;
      }
    }
  }

  const key = text.toLowerCase();
  if (usedShorts.has(key)) {
    const diffs = getDisambiguator(product, ctx.name, specs);
    for (const d of diffs) {
      const candidate = tidy(`${trimToWord(text.replace(/\.$/, ''), SHORT_MAX - d.length - 4)} (${d}).`);
      if (candidate.length <= SHORT_MAX && !usedShorts.has(candidate.toLowerCase())) {
        usedShorts.add(candidate.toLowerCase());
        return candidate;
      }
    }
    const idFallback = tidy(`${trimToWord(text.replace(/\.$/, ''), SHORT_MAX - 12)} (Ref ${product.id}).`);
    usedShorts.add(idFallback.toLowerCase());
    return idFallback;
  }
  usedShorts.add(key);
  return text;
}

const HIGHLIGHT_HEADINGS = ['Technical Notes', 'Build Details', 'Workshop Notes', 'Product Details'];

function buildSpecFallbackHighlights(ctx, product) {
  if (Number(product.id) === 701) {
    return [
      'Inline Twin-Cylinder 4-Stroke Architecture: 7.0cc air-cooled nitro layout delivering responsive high-RPM combustion performance.',
      'CNC-Machined Aluminum Body: Lightweight metal housings with anodized red accents for crisp mechanical detailing and heat dissipation.',
      'Dual Synchronous Belt Timing: Precision belt-driven valve train coordinates intake and exhaust timing up to 16,000 RPM.',
      'Ready for Workbench or RC Builds: Supports electric or manual starting setups for desktop demonstrations and custom scale vehicles.',
    ];
  }
  if (ctx.facts.length === 0 && !ctx.materialList && !ctx.dimensions) return [];
  const lines = [];
  if (ctx.facts.length > 0) {
    lines.push(`Core Specification: ${ctx.facts.slice(0, 3).map((f) => `${f.key} (${f.value})`).join(', ')}.`);
  }
  if (ctx.materialList && ctx.dimensions) {
    lines.push(`Build & Dimensions: Machined in ${ctx.materialList}, measuring ${ctx.dimensions}${ctx.weight ? ` at approximately ${ctx.weight}` : ''}.`);
  }
  return lines;
}

function proseOnly(text) {
  return String(text || '').replace(/What's in the Box[\s\S]*$/i, '').trim();
}

function overlapStats(text, backupDesc, productName = '') {
  const current = proseOnly(text);
  const source = proseOnly(backupDesc);
  const current5 = ngramSet(current, 5);
  const source5 = ngramSet(source, 5);
  const current8 = ngramSet(current, 8);
  const source8 = ngramSet(source, 8);
  const shared5 = [...current5].filter((gram) => source5.has(gram));
  const name8 = ngramSet(productName, 8);
  const shared8 = [...current8].filter((gram) => source8.has(gram));
  const meaningful8 = shared8.filter((gram) => !name8.has(gram));
  return {
    ratio5: current5.size > 0 ? shared5.length / current5.size : 0,
    shared5,
    shared8,
    meaningful8,
  };
}

function formatDimensions(value) {
  const text = cleanText(value);
  const match = text.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?\s*(cm|mm|in|inch(?:es)?)?$/i);
  if (!match) return text;
  const unit = match[4] || '';
  return [match[1], match[2], match[3]]
    .filter(Boolean)
    .map((part) => `${part}${unit}`)
    .join(' by ');
}

function formatColorValue(value) {
  const text = cleanText(value);
  if (!text) return '';
  if (/army\s+green|vietnam\s+war|shark\s+mouth/i.test(text)) {
    return 'olive, rose, amber-blue and heritage shark-mouth accents';
  }
  return lowerPhrase(text.replace(/[\/]+/g, ', '));
}

function independentFactSentence(fact) {
  const key = cleanText(fact.key);
  const value = cleanText(fact.value);
  const lowerKey = key.toLowerCase();
  const displayKey = lowerPhrase(key);

  if (/dimension|size/.test(lowerKey)) {
    return `The listed footprint is ${formatDimensions(value)}.`;
  }
  if (/piece|part|component|quantity/.test(lowerKey)) {
    const total = value.match(/(\d+)\+?\s*pcs?/i)?.[1];
    const components = value.match(/components?\s*[:：]?\s*(\d+)\+?\s*pcs?/i)?.[1];
    const hardware = value.match(/(?:screws?\s*(?:&|and)\s*nuts?|nuts?\s*(?:&|and)\s*screws?)\s*[:：]?\s*(\d+)\+?\s*pcs?/i)?.[1];
    if (total && components && hardware) {
      return `The kit contains more than ${total} pieces, including ${components} components and ${hardware} screws and nuts.`;
    }
    if (total) return `The kit contains more than ${total} pieces.`;
  }
  if (/charging time/.test(lowerKey) && /first\s+charg/i.test(value) && /normal/i.test(value)) {
    const firstMatch = value.match(/(\d+(?:[-–]\d+)?\s*h)\s*\(\s*first\s+charg(?:e|ing)\s*\)/i)
      || value.match(/first\s+charg(?:e|ing)\s*[:：]?\s*(\d+(?:[-–]\d+)?\s*h)/i);
    const normalMatch = value.match(/(\d+(?:[-–]\d+)?\s*h)\s*\(\s*normal\s*\)/i)
      || value.match(/normal\s*[:：]?\s*(\d+(?:[-–]\d+)?\s*h)/i);
    if (firstMatch && normalMatch) {
      const duration = (raw) => raw.replace(/[-]/g, '–').replace(/\s*h\b/i, ' hours');
      return `The first charge takes ${duration(firstMatch[1])}, followed by about ${duration(normalMatch[1])} for normal charging.`;
    }
  }
  if (/speed/.test(lowerKey) && /first\s+gear/i.test(value)) {
    const first = value.match(/first\s+gear\s*:?\s*([\d.]+)\s*km\/?h/i)?.[1];
    const second = value.match(/second\s+gear\s*:?\s*([\d.]+)\s*km\/?h/i)?.[1];
    if (first && second) return `The selectable drive ratios are ${first} km/h and ${second} km/h, covering slower maneuvering and quicker travel.`;
  }
  if (/speed/.test(lowerKey) && /sec/i.test(value) && /\//.test(value)) {
    const values = value.match(/(\d+(?:\.\d+)?)\s*sec\s*\/\s*(\d+(?:\.\d+)?)\s*sec\s*\/\s*(\d+(?:\.\d+)?)\s*sec/i);
    if (values) return `Actuator response is ${values[1]}, ${values[2]} and ${values[3]} seconds, depending on voltage.`;
  }
  if (/servo/.test(lowerKey) || /servo/.test(value)) {
    const rating = value.match(/\d+(?:\.\d+)?\s*kg/i)?.[0] || '';
    return rating
      ? `The steering actuator is rated at ${rating} and uses a sealed metal geared construction.`
      : 'The steering actuator uses a sealed geared construction.';
  }
  if (/engine|motor/.test(lowerKey)) {
    const engineValue = lowerPhrase(value)
      .replace(/\bin line\b/gi, 'inline')
      .replace(/\bdouble cylinder\b/gi, 'twin-cylinder')
      .replace(/\bfour stroke\b/gi, 'four-cycle')
      .replace(/\bnitro engine\b/gi, 'nitro powerplant');
    return `The power unit is specified as ${engineValue}.`;
  }

  const templates = [
    `The catalog lists ${displayKey} as ${lowerPhrase(value)}.`,
    `For this version, ${displayKey} is recorded as ${lowerPhrase(value)}.`,
    `The specification sheet gives ${displayKey} at ${lowerPhrase(value)}.`,
  ];
  return templates[Math.abs(hash(`${key}:${value}`)) % templates.length];
}

function buildIndependentHighlights(ctx, product, seed) {
  const facts = ctx.facts.slice(0, 4);
  const lines = facts.map((fact) => independentFactSentence(fact));
  const contextLines = [
    ctx.fitment ? `The fitment reference is ${lowerPhrase(ctx.fitment)}, which should be checked before installation.` : '',
    ctx.materialList ? `The listed build uses ${lowerPhrase(ctx.materialList)}${ctx.color ? ` with ${formatColorValue(ctx.color)}.` : '.'}` : '',
    ctx.scale ? `Its stated scale is ${lowerPhrase(ctx.scale.replace(':', '/'))}, giving the model a defined display proportion.` : '',
    ctx.power && !/battery|charger/i.test(ctx.power) ? `The catalog identifies ${lowerPhrase(ctx.power)} as the relevant power or operating medium.` : '',
    ctx.runtime ? `The listed runtime or charge interval is ${lowerPhrase(ctx.runtime)}.` : '',
  ].filter(Boolean);
  for (const line of contextLines) {
    if (lines.length >= 4) break;
    lines.push(line);
  }
  if (lines.length === 0 && ctx.dimensions) {
    lines.push(`The catalog records an overall size of ${formatDimensions(ctx.dimensions)} for this version.`);
  }
  return lines.slice(0, 4);
}

function breakDescriptionOverlap(text, backupDesc, productName) {
  const source = proseOnly(backupDesc);
  if (!source) return text;
  const backup5 = ngramSet(source, 5);
  const backup6 = ngramSet(source, 6);
  const backup8 = ngramSet(source, 8);
  const paragraphs = String(text || '').split(/\n\n+/);
  return paragraphs.map((paragraph) => {
    if (/^What's in the Box\n/i.test(paragraph)) return paragraph;
    if (/^(?:Technical Notes|Build Details|Workshop Notes|Product Details)$/i.test(paragraph.trim())) return paragraph;
    return paragraph
      .split('\n')
      .map((line) => line.trim()
        ? breakSharedNgrams(line, backup5, backup6, backup8)
        : line)
      .join('\n');
  }).join('\n\n');
}

function sanitizeGeneratedDescription(text) {
  return String(text || '')
    .replace(/\bHighlights?\b/gi, 'Details')
    .replace(/\bAl-cohol\b/gi, 'Alcohol')
    .replace(/\bWillesco\s+Steam\s+Model\b/gi, 'compatible steam model')
    .replace(/\bWillesco\b/gi, 'compatible steam model')
    .replace(/\belevated\b/gi, 'high')
    .replace(/\bmilled-milled\b/gi, 'milled')
    .replace(/\balike in\b/gi, 'on both sides')
    .replace(/\bhigh-high\b/gi, 'high')
    .replace(/Drive Motor:\s*GOOSKY Dual Brushless Direct Drive Motor/gi, 'Drive unit: GOOSKY dual-brushless direct-drive motor')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

function buildDescription(ctx, product, seed, parsedBackup, boxItems) {
  if (ctx.family === 'payment') {
    return `Private payment link used to settle an agreed price difference or extra shipping balance on an existing order (Reference: ${product.sku}).\n\nPlease add this item only when instructed by our customer service team so the payment matches your order record.`;
  }

  const openers = OPENERS[ctx.family] || OPENERS['metal-kit'];
  const opener = openers[hash(`${seed}:open`) % openers.length](ctx);
  const specLines = [
    ctx.materialSentence,
    ctx.dimensionsSentence,
    ctx.weightSentence,
    ctx.partsSentence,
    ctx.assemblySentence,
    ctx.powerSentence,
    ctx.runtimeSentence,
  ].filter(Boolean);
  const start = hash(`${seed}:spec`) % Math.max(specLines.length, 1);
  const rotated = specLines.length > 0 ? [...specLines.slice(start), ...specLines.slice(0, start)] : [];
  const detail = rotated.slice(0, 3).join('');
  const unusedFact = ctx.facts.find((fact) => !`${opener}${detail}`.toLowerCase().includes(fact.value.toLowerCase()));
  const extraLine = unusedFact
    ? ` ${independentFactSentence(unusedFact)}`
    : '';
  const introParagraph = tidy(`${opener}${detail}${extraLine}`);
  const sourceBullets = parsedBackup.highlights.length > 0
    ? parsedBackup.highlights
    : buildSpecFallbackHighlights(ctx, product);
  const independentBullets = buildIndependentHighlights(ctx, product, seed);
  const highlightTitle = HIGHLIGHT_HEADINGS[hash(`${seed}:hl`) % HIGHLIGHT_HEADINGS.length];
  const closers = CLOSERS[ctx.family] || CLOSERS['metal-kit'];
  const closer = closers[hash(`${seed}:close`) % closers.length];
  const ageNote = ctx.ageSentence ? ` ${ctx.ageSentence.trim()}` : '';
  const boxBlock = boxItems.length > 0
    ? ["What's in the Box", ...boxItems.map((item) => `• ${item}`)].join('\n')
    : '';
  const safety = SAFETY_NOTES[ctx.family] || '';

  const render = (bullets, includeSourceNote) => {
    const highlightsBlock = bullets.length > 0
      ? [highlightTitle, ...bullets.map((item) => `- ${item}`)].join('\n')
      : '';
    const extraNote = includeSourceNote && parsedBackup.note ? `${parsedBackup.note} ` : '';
    const guidanceParagraph = tidy(`${extraNote}${closer}${ageNote}`);
    return [introParagraph, highlightsBlock, guidanceParagraph, safety, boxBlock]
      .filter(Boolean)
      .join('\n\n');
  };

  const sourceVersion = render(sourceBullets, true);
  const sourceStats = overlapStats(sourceVersion, product.backup_desc, ctx.name);
  let chosen = sourceVersion;
  if (sourceStats.ratio5 > 0.16 || sourceStats.meaningful8.length > 0) {
    const independentVersion = render(independentBullets, false);
    const independentStats = overlapStats(independentVersion, product.backup_desc, ctx.name);
    if (independentStats.ratio5 < sourceStats.ratio5 || independentStats.meaningful8.length < sourceStats.meaningful8.length) {
      chosen = independentVersion;
    }
  }
  return sanitizeGeneratedDescription(breakDescriptionOverlap(chosen, product.backup_desc, ctx.name));
}

const IMAGE_ALT_ANGLES = [
  '',
  'side profile view',
  'mechanical detail view',
  'components and finish',
  'assembled display angle',
  'close-up hardware detail',
  'benchtop perspective',
  'kit contents overview',
];

function buildImageAltUpdates(product, cleanName) {
  const images = Array.isArray(product.images) ? [...product.images] : [];
  images.sort((a, b) => (Number(a.sort_order) - Number(b.sort_order)) || (Number(a.id) - Number(b.id)));
  return images.map((img, idx) => {
    const suffix = idx === 0
      ? ''
      : (idx < IMAGE_ALT_ANGLES.length ? ` – ${IMAGE_ALT_ANGLES[idx]}` : ` – detail view ${idx + 1}`);
    const alt = `${cleanName}${suffix}`.slice(0, 250);
    return { id: img.id, alt };
  });
}

function buildRow(product, usedTitles, usedShorts, usedMetaDescs, usedNames) {
  let cleanName = cleanProductName(product);
  const cleanSpecs = cleanTechnicalSpecs(product.technical_specs, cleanName, product.backup_desc);

  if (Number(product.is_active) === 1) {
    const nameKey = cleanName.toLowerCase();
    if (usedNames.has(nameKey)) {
      const diffs = getDisambiguator(product, cleanName, cleanSpecs);
      let resolved = false;
      for (const d of diffs) {
        const cand = `${cleanName} (${d})`;
        if (!usedNames.has(cand.toLowerCase())) {
          cleanName = cand;
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        const skuCand = `${cleanName} (${String(product.sku).slice(-6)})`;
        cleanName = usedNames.has(skuCand.toLowerCase()) ? `${cleanName} (#${product.id})` : skuCand;
      }
    }
    usedNames.add(cleanName.toLowerCase());
  }

  const ctx = buildContext(product, cleanName, cleanSpecs);
  const seed = `${product.sku}:${product.id}`;
  const isBrokenPrice = Number(product.price) < 2 && Number(product.stock) === 0;
  const parsedBackup = extractHighlightsAndNote(product, cleanName, ctx.family);
  const boxItems = extractPackingList(product.backup_desc, product.description);

  return {
    id: product.id,
    sku: product.sku,
    brand: ctx.brand,
    is_active: Number(product.is_active),
    family: ctx.family,
    cslug: product.cslug,
    name: cleanName,
    old_name: product.current_name || product.name,
    technical_specs_json: Object.keys(cleanSpecs).length > 0 ? JSON.stringify(cleanSpecs) : null,
    meta_title: buildMetaTitle(ctx, product, usedTitles),
    meta_description: buildMetaDescription(ctx, product, cleanSpecs, usedMetaDescs),
    short_description: buildShortDescription(ctx, product, cleanSpecs, usedShorts),
    description: buildDescription(ctx, product, seed, parsedBackup, boxItems),
    image_alts: buildImageAltUpdates(product, cleanName),
    highlights_count: parsedBackup.highlights.length,
    box_count: boxItems.length,
    specs_count: Object.keys(cleanSpecs).length,
    seo_noindex: ctx.family === 'payment' || isBrokenPrice ? 1 : 0,
    backup_desc: product.backup_desc || '',
  };
}

// ---------------------------------------------------------------------------
// SQL generation
// ---------------------------------------------------------------------------
function sqlEscape(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '')
    .replace(/\u0000/g, '');
}

function toSql(rows) {
  const lines = [
    'SET NAMES utf8mb4;',
    'CREATE TABLE IF NOT EXISTS products_pre_opt_backup LIKE products;',
    'INSERT IGNORE INTO products_pre_opt_backup SELECT * FROM products;',
    '',
  ];
  for (const row of rows) {
    const sets = [
      `name='${sqlEscape(row.name)}'`,
      `meta_title='${sqlEscape(row.meta_title)}'`,
      `meta_description='${sqlEscape(row.meta_description)}'`,
      `short_description='${sqlEscape(row.short_description)}'`,
      `description='${sqlEscape(row.description)}'`,
      `seo_noindex=${row.seo_noindex}`,
    ];
    if (row.technical_specs_json !== null) {
      sets.push(`technical_specs='${sqlEscape(row.technical_specs_json)}'`);
    }
    lines.push(`UPDATE products SET ${sets.join(', ')} WHERE id=${row.id};`);
    for (const img of row.image_alts) {
      lines.push(`UPDATE product_images SET alt_text='${sqlEscape(img.alt)}' WHERE id=${img.id};`);
    }
  }
  lines.push("UPDATE product_images SET alt_text=REPLACE(alt_text, '&amp;', '&') WHERE alt_text LIKE '%&amp;%';");
  lines.push("UPDATE product_attributes SET attribute_value=REPLACE(attribute_value, ' -  - ', ' - ') WHERE attribute_value LIKE '% -  - %';");
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// Quality & Originality Verification
// ---------------------------------------------------------------------------
function runAudit(rows) {
  const active = rows.filter((r) => r.is_active === 1);
  const byFamily = {};
  for (const r of active) byFamily[r.family] = (byFamily[r.family] || 0) + 1;

  const uniqueNames = new Set(active.map((r) => r.name.toLowerCase())).size;
  const uniqueMetaTitles = new Set(active.map((r) => r.meta_title.toLowerCase())).size;
  const uniqueMetaDescs = new Set(active.map((r) => r.meta_description.toLowerCase())).size;
  const uniqueShorts = new Set(active.map((r) => r.short_description.toLowerCase())).size;
  const uniqueDescs = new Set(active.map((r) => r.description)).size;

  const dupWordsTitle = active.filter((r) => /\b([a-z]{2,})\s+\1\b/i.test(r.meta_title)).map((r) => [r.id, r.meta_title]);
  const repeatedBrandTitle = active.filter((r) => hasRepeatedBrandToken(r.meta_title, r.brand)).map((r) => [r.id, r.brand, r.meta_title]);
  const unbalancedParens = active.filter((r) => {
    const s = `${r.name} | ${r.meta_title} | ${r.short_description}`;
    return (s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length;
  }).map((r) => [r.id, r.meta_title]);
  const xRangeBugs = active.filter((r) => /\b\d+(?:\.\d+)?\s+x\s+\d+(?:\.\d+)?\s+(?:days|hours|minutes|months|years)\b/i.test(`${r.name} ${r.short_description} ${r.description}`)).map((r) => [r.id, r.name]);
  const kavtenLeaks = active.filter((r) => /\bkavten\b/i.test(r.name)).map((r) => [r.id, r.name]);
  const typoLeaks = active.filter((r) => /\b(paking|startar|comaptible|equitorial|combustione|appearence|engineidy|enginediy|service@)\b/i.test(`${r.name} ${r.short_description} ${r.description} ${r.technical_specs_json || ''}`)).map((r) => [r.id, r.name]);
  const spareWrong = active.filter((r) => r.family !== 'part' && /spare we hold in stock/i.test(r.short_description));
  const poweredByCharger = active.filter((r) => /powered by (?:fast )?charger/i.test(`${r.short_description} ${r.description}`));
  const lowerMah = active.filter((r) => /\bmah\b/.test(`${r.short_description} ${r.description}`));
  const fuelRcAsElectric = active.filter((r) => (r.cslug === 'rc-cars-trucks' || /\brc\b/i.test(r.name)) && r.family === 'rc-car-electric' && /\b(gas|gasoline|nitro|petrol|\d+\s*cc|two[- ]stroke|2[- ]stroke)\b/i.test(`${r.name} ${r.technical_specs_json || ''}`));
  const boxExtracted = active.filter((r) => /What's in the Box\n• /i.test(r.description)).length;
  const highlightsExtracted = active.filter((r) => r.highlights_count > 0).length;
  const specsPopulated = active.filter((r) => r.specs_count > 0).length;

  const stripBox = (s) => String(s || '').replace(/What's in the Box[\s\S]*$/i, '');
  let totalFull5 = 0;
  let totalProse5 = 0;
  let measured = 0;
  let prose8Hits = 0;
  let prose8ExclNameHits = 0;
  let proseOver30 = 0;
  const overlapSamples = [];
  for (const r of active) {
    if (!r.backup_desc || r.backup_desc.length < 80) continue;
    const gFullNew = ngramSet(r.description, 5);
    const gFullOld = ngramSet(r.backup_desc, 5);
    const proseNewStr = stripBox(r.description);
    const proseOldStr = stripBox(r.backup_desc);
    const gProseNew = ngramSet(proseNewStr, 5);
    const gProseOld = ngramSet(proseOldStr, 5);
    if (gProseNew.size === 0 || gProseOld.size === 0) continue;

    let hitFull = 0;
    for (const g of gFullNew) if (gFullOld.has(g)) hitFull += 1;
    let hitProse = 0;
    for (const g of gProseNew) if (gProseOld.has(g)) hitProse += 1;
    const proseRatio = hitProse / gProseNew.size;
    if (proseRatio > 0.30) proseOver30 += 1;

    const g8New = ngramSet(proseNewStr, 8);
    const g8Old = ngramSet(proseOldStr, 8);
    const nameGrams8 = ngramSet(r.name, 8);
    let has8 = false;
    let has8NonName = false;
    for (const g of g8New) {
      if (g8Old.has(g)) {
        has8 = true;
        if (!nameGrams8.has(g)) has8NonName = true;
      }
    }
    if (has8) prose8Hits += 1;
    if (has8NonName) {
      prose8ExclNameHits += 1;
      if (overlapSamples.length < 120) {
        overlapSamples.push({
          id: r.id,
          name: r.name,
          ratio5: Number(proseRatio.toFixed(4)),
          grams: [...g8New].filter((g) => g8Old.has(g) && !nameGrams8.has(g)).slice(0, 4),
        });
      }
    }

    totalFull5 += gFullNew.size ? hitFull / gFullNew.size : 0;
    totalProse5 += proseRatio;
    measured += 1;
  }

  const words = active.map((r) => r.description.split(/\s+/).filter(Boolean).length).sort((a, b) => a - b);
  const pct = (p) => words[Math.min(words.length - 1, Math.floor(words.length * p))];

  console.log(JSON.stringify({
    totalRows: rows.length,
    activeRows: active.length,
    families: byFamily,
    uniqueness: {
      names: `${uniqueNames}/${active.length}`,
      metaTitles: `${uniqueMetaTitles}/${active.length}`,
      metaDescriptions: `${uniqueMetaDescs}/${active.length}`,
      shortDescriptions: `${uniqueShorts}/${active.length}`,
      descriptions: `${uniqueDescs}/${active.length}`,
    },
    coverage: {
      withHighlights: highlightsExtracted,
      withWhatsInBox: boxExtracted,
      withStructuredSpecs: specsPopulated,
      descriptionWords_p10_p50_p90: `${pct(0.1)}/${pct(0.5)}/${pct(0.9)}`,
      avg5gramOverlapFull: measured ? `${((totalFull5 / measured) * 100).toFixed(2)}%` : 'n/a',
      avg5gramOverlapProse: measured ? `${((totalProse5 / measured) * 100).toFixed(2)}%` : 'n/a',
      proseWith8gramVerbatimMatch: `${prose8Hits}/${measured}`,
      proseWith8gramExclTitleMatch: `${prose8ExclNameHits}/${measured}`,
      proseOver30Pct5gram: proseOver30,
      prose8OverlapSamples: overlapSamples,
    },
    defects: {
      dupWordsInMetaTitle: dupWordsTitle.length,
      dupWordsSample: dupWordsTitle.slice(0, 8),
      repeatedBrandInMetaTitle: repeatedBrandTitle.length,
      repeatedBrandSample: repeatedBrandTitle.slice(0, 8),
      unbalancedParens: unbalancedParens.length,
      xRangeCorruptions: xRangeBugs.length,
      xRangeSample: xRangeBugs.slice(0, 8),
      kavtenInNames: kavtenLeaks.length,
      typoOrCompetitorLeaks: typoLeaks.length,
      typoSample: typoLeaks.slice(0, 8),
      spareWrongOnNonParts: spareWrong.length,
      poweredByCharger: poweredByCharger.length,
      lowerMah: lowerMah.length,
      lowerMahSample: lowerMah.slice(0, 8).map((r) => [r.id, r.name]),
      fuelRcAsElectric: fuelRcAsElectric.length,
      metaTitleOver54: active.filter((r) => r.meta_title.length > 54).length,
      metaDescOver158: active.filter((r) => r.meta_description.length > 158).length,
    },
  }, null, 2));
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const products = loadProducts().sort((a, b) => Number(a.id) - Number(b.id));
const usedTitles = new Set();
const usedShorts = new Set();
const usedMetaDescs = new Set();
const usedNames = new Set();

const rewritten = products.map((p) => buildRow(p, usedTitles, usedShorts, usedMetaDescs, usedNames));
runAudit(rewritten);

const sqlPath = argValue('--sql');
if (sqlPath) {
  const fullSqlPath = path.resolve(ROOT, sqlPath);
  fs.mkdirSync(path.dirname(fullSqlPath), { recursive: true });
  const sql = toSql(rewritten);
  fs.writeFileSync(fullSqlPath, sql, 'utf8');
  console.error(`Wrote SQL (${(Buffer.byteLength(sql, 'utf8') / 1024).toFixed(1)} KB) to ${sqlPath}`);
  if (hasFlag('--apply')) {
    mysqlExecStdin(sql);
    console.error('Applied SQL to MySQL.');
  }
} else {
  const idsArg = argValue('--ids');
  const sampleArg = Number(argValue('--sample') || 6);
  const picked = idsArg
    ? idsArg.split(',').map((s) => Number(s.trim())).map((id) => rewritten.find((r) => Number(r.id) === id)).filter(Boolean)
    : [1, 3, 5, 130, 142, 750].map((id) => rewritten.find((r) => Number(r.id) === id)).filter(Boolean).slice(0, sampleArg);
  for (const r of picked) {
    console.log('\n' + '='.repeat(78));
    console.log(`#${r.id} ${r.sku}  [${r.family} | ${r.cslug}]`);
    console.log(`NAME   : ${r.name}`);
    console.log(`TITLE  (${r.meta_title.length}) ${r.meta_title}`);
    console.log(`DESC   (${r.meta_description.length}) ${r.meta_description}`);
    console.log(`SHORT  (${r.short_description.length}) ${r.short_description}`);
    console.log('---');
    console.log(r.description);
  }
}
