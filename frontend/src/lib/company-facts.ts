export const COMPANY_FACTS = {
  foundingYear: 2019,
  experienceYears: 5,
  productCount: 1500,
  engineBrands: 15,
} as const;

const LEGACY_COPY_REPLACEMENTS: Array<[string, string]> = [
  [
    'Kavten- One-Stop CNC Solution Supplier',
    'Model Engine & RC Parts Store',
  ],
  [
    'Your Trusted Partner Since 2005',
    'CISON, ENJOMOR, TOYAN, RETROL and 15+ engine brands',
  ],
  [
    '5,000sqm Workshop Facility',
    '1,500+ Products In Stock',
  ],
  [
    'Top 3 Fanuc Supplier in China',
    'Model engines, RC cars, Stirling engines and accessories',
  ],
  [
    '20+ Years Professional Service',
    '15+ Engine Brands Stocked',
  ],
  [
    'Kunshan, Jiangsu Province, China',
    'Worldwide Online Dispatch',
  ],
  [
    'Kunshan, China',
    'Worldwide Online Dispatch',
  ],
];

export function normalizeLegacyCompanyText(value: unknown): string {
  let text = String(value ?? '');
  for (const [legacy, replacement] of LEGACY_COPY_REPLACEMENTS) {
    text = text.split(legacy).join(replacement);
  }

  return text
    .replace(/\b2005\b/g, String(COMPANY_FACTS.foundingYear))
    .replace(/\b2007\b/g, String(COMPANY_FACTS.foundingYear))
    .replace(/100,000\+?\s*items(?:\s*regularly\s*stocked)?/gi, '1,500+ products stocked')
    .replace(/5,000\s*(?:sqm|m²)?/gi, '1,500+ products')
    .replace(/\b5000\s*(?:sqm|m²)?/gi, '1,500+ products')
    .replace(/3,500\s*(?:sqm|m²)?/gi, '1,500+ products')
    .replace(/\b20\+\s*years?/gi, '15+ engine brands')
    .replace(/more than 20 years/gi, '15+ engine brands');
}

export function normalizeCompanyStat<T extends Record<string, unknown>>(stat: T): T {
  const next = { ...stat } as Record<string, unknown>;
  const context = `${String(stat.label || '')} ${String(stat.description || '')}`.toLowerCase();

  next.label = normalizeLegacyCompanyText(stat.label);
  next.description = normalizeLegacyCompanyText(stat.description);

  if (/years? experience|industry experience/.test(context)) {
    next.value = COMPANY_FACTS.experienceYears;
    next.suffix = '+';
    next.description = 'Dedicated to the model engine community';
  } else if (/workshop|facility|square meters|\bsqm\b|items stocked|regular inventory/.test(context)) {
    next.value = COMPANY_FACTS.productCount;
    next.suffix = '+';
    next.label = 'Products Stocked';
    next.description = 'Engines, RC vehicles, kits and spare parts';
  } else if (/brands?/.test(context)) {
    next.value = COMPANY_FACTS.engineBrands;
    next.suffix = '+';
    next.description = 'CISON, ENJOMOR, TOYAN, RETROL, SEMTO and more';
  }

  return next as T;
}
