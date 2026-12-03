import { Cog, Flame, CloudFog, CarFront, Puzzle, FlaskConical, Wrench, Boxes, type LucideIcon } from 'lucide-react';

// Line icons for the storefront categories (replaces the old emoji glyphs,
// which rendered differently on every OS and looked out of place).
const ICONS: Record<string, LucideIcon> = {
  'model-engines': Cog,
  'stirling-engines': Flame,
  'steam-engines': CloudFog,
  'rc-vehicles': CarFront,
  '3d-metal-model-kits': Puzzle,
  'science-stem-kits': FlaskConical,
  'parts-accessories': Wrench,
};

export default function CategoryIcon({ slug, className = 'h-5 w-5' }: { slug: string; className?: string }) {
  const Icon = ICONS[slug] || Boxes;
  return <Icon className={className} strokeWidth={2} aria-hidden="true" />;
}
