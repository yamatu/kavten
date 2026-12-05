// Storefront navigation tree fallback & tone map.
// Live storefront navigation reads the backend /public/categories tree directly
// so admin additions, reorders, images and toggles take effect automatically.
// This list mirrors the baseline catalog so SSR / first paint has zero layout shift.

export type StoreSubcategory = { id: number; slug: string };
export type StoreCategory = {
  id: number;
  slug: string;
  tone: string;
  children: StoreSubcategory[];
};

const FALLBACK_TONES = ['#FDF1EE', '#FDF6E4', '#F3F5F8', '#F1F7F4', '#F5F3FA', '#F1F6FA', '#F6F3ED'];

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    id: 1, slug: 'model-engines', tone: '#FDF1EE',
    children: [
      { id: 11, slug: 'v8-engines' },
      { id: 12, slug: 'v12-v6-engines' },
      { id: 13, slug: 'inline-twin-engines' },
      { id: 17, slug: 'hit-miss-stationary-engines' },
      { id: 14, slug: 'gas-nitro-engines' },
      { id: 18, slug: 'rc-fuel-engines' },
      { id: 15, slug: 'jet-turbine-engines' },
      { id: 16, slug: 'more-engine-models' },
    ],
  },
  {
    id: 2, slug: 'stirling-engines', tone: '#FDF6E4',
    children: [
      { id: 21, slug: 'single-cylinder-stirling' },
      { id: 22, slug: 'multi-cylinder-stirling' },
      { id: 23, slug: 'low-temperature-stirling' },
      { id: 24, slug: 'stirling-vehicles' },
      { id: 25, slug: 'vacuum-engines' },
    ],
  },
  {
    id: 3, slug: 'steam-engines', tone: '#F3F5F8',
    children: [
      { id: 31, slug: 'stationary-steam-engines' },
      { id: 32, slug: 'marine-steam-engines' },
      { id: 33, slug: 'steam-turbines-vehicles' },
      { id: 34, slug: 'steam-boilers-fittings' },
    ],
  },
  {
    id: 4, slug: 'rc-vehicles', tone: '#F1F7F4',
    children: [
      { id: 41, slug: 'rc-cars-trucks' },
      { id: 42, slug: 'rc-helicopters' },
      { id: 43, slug: 'rc-airplanes' },
      { id: 44, slug: 'rc-tanks' },
      { id: 45, slug: 'rc-boats' },
    ],
  },
  {
    id: 5, slug: '3d-metal-model-kits', tone: '#F5F3FA',
    children: [
      { id: 51, slug: 'metal-insects-arachnids' },
      { id: 52, slug: 'metal-animals-marine' },
      { id: 53, slug: 'metal-dinosaurs-dragons' },
      { id: 54, slug: 'metal-mecha-vehicles' },
      { id: 55, slug: 'wooden-kinetic-models' },
    ],
  },
  {
    id: 6, slug: 'science-stem-kits', tone: '#F1F6FA',
    children: [
      { id: 61, slug: 'tesla-coils' },
      { id: 64, slug: 'electromagnetic-motors' },
      { id: 65, slug: 'mechanical-lamps-decor' },
      { id: 62, slug: 'science-experiments' },
      { id: 63, slug: 'astronomy-gear' },
    ],
  },
  {
    id: 7, slug: 'parts-accessories', tone: '#F6F3ED',
    children: [
      { id: 71, slug: 'engine-parts' },
      { id: 74, slug: 'starters-ignition-electronics' },
      { id: 75, slug: 'tools-stands-fuel' },
      { id: 72, slug: 'stirling-steam-parts' },
      { id: 73, slug: 'rc-parts' },
    ],
  },
];

export function getCategoryTone(slug: string, index = 0): string {
  const match = STORE_CATEGORIES.find((c) => c.slug === slug);
  if (match) return match.tone;
  return FALLBACK_TONES[Math.abs(index) % FALLBACK_TONES.length];
}

export const STORE_BRANDS = ['CISON', 'ENJOMOR', 'TOYAN', 'RETROL', 'SEMTO', 'TECHING', 'SKYMECH', 'KACIO', 'VRX', 'HSP', 'FLYWING', 'YU XIANG'];

export function categoryHref(parentSlug: string, childSlug?: string): string {
  return childSlug ? `/categories/${parentSlug}/${childSlug}` : `/categories/${parentSlug}`;
}

export function categoryLabelKey(slug: string): string {
  return `cat.${slug}`;
}
