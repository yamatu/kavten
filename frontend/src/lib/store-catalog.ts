// Storefront navigation tree. IDs and slugs mirror the categories created by
// The catalog importer so links work before the API tree has loaded.

export type StoreSubcategory = { id: number; slug: string };
export type StoreCategory = {
  id: number;
  slug: string;
  tone: string;
  children: StoreSubcategory[];
};

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    id: 1, slug: 'model-engines', tone: '#FDF1EE',
    children: [
      { id: 11, slug: 'v8-engines' },
      { id: 12, slug: 'v12-v6-engines' },
      { id: 13, slug: 'inline-twin-engines' },
      { id: 14, slug: 'gas-nitro-engines' },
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
  { id: 3, slug: 'steam-engines', tone: '#F3F5F8', children: [] },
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
  { id: 5, slug: '3d-metal-model-kits', tone: '#F5F3FA', children: [] },
  {
    id: 6, slug: 'science-stem-kits', tone: '#F1F6FA',
    children: [
      { id: 61, slug: 'tesla-coils' },
      { id: 62, slug: 'science-experiments' },
      { id: 63, slug: 'astronomy-gear' },
    ],
  },
  {
    id: 7, slug: 'parts-accessories', tone: '#F6F3ED',
    children: [
      { id: 71, slug: 'engine-parts' },
      { id: 72, slug: 'stirling-steam-parts' },
      { id: 73, slug: 'rc-parts' },
    ],
  },
];

export const STORE_BRANDS = ['CISON', 'ENJOMOR', 'TOYAN', 'RETROL', 'SEMTO', 'TECHING', 'SKYMECH', 'KACIO', 'VRX', 'HSP', 'FLYWING', 'YU XIANG'];

export function categoryHref(parentSlug: string, childSlug?: string): string {
  return childSlug ? `/categories/${parentSlug}/${childSlug}` : `/categories/${parentSlug}`;
}

export function categoryLabelKey(slug: string): string {
  return `cat.${slug}`;
}
