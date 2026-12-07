import { getRequestBaseUrl } from '@/lib/request-url';
import { getStoreCategoryTree, getStoreProductFacets } from '@/services/storefront.server';
import { getCommercePolicyCached } from '@/services/commerce-policy.server';
import { commercePolicyReturnShippingText, isCommercePolicyConfirmed } from '@/lib/commerce-policy';
import { BRAND_DESCRIPTION } from '@/lib/structured-data';
import { getCategorySeo } from '@/lib/category-seo';
import { STORE_BRANDS } from '@/lib/store-catalog';
import { CURATED_BRANDS, brandToSlug } from '@/lib/brands';
import { SITE_NAME } from '@/lib/seo';
import { getAllPublishedArticles } from '@/lib/article-sitemap';
import { getPublicManualsServer } from '@/services/manual.server';

export const revalidate = 3600;

async function getGuideLines(baseUrl: string): Promise<string[]> {
  try {
    const articles = await getAllPublishedArticles('blog');
    return articles.slice(0, 50).map((article) => {
      const path = article.public_path || `/blog/${article.slug}`;
      const summary = String(article.summary || '').replace(/\s+/g, ' ').trim();
      return `- [${article.title}](${baseUrl}${path})${summary ? `: ${summary}` : ''}`;
    });
  } catch {
    // The guide list is optional; never fail llms.txt because of it.
    return [];
  }
}

/**
 * /llms.txt — a compact, plain-text map of the store for AI answer engines.
 * It only restates facts the site itself publishes.
 */
export async function GET() {
  const baseUrl = await getRequestBaseUrl();
  const [tree, policy, guideLines, facets, manualsPayload] = await Promise.all([
    getStoreCategoryTree(),
    getCommercePolicyCached(),
    getGuideLines(baseUrl),
    getStoreProductFacets(),
    getPublicManualsServer(),
  ]);
  const total = tree.reduce((sum, node) => sum + (node.product_count || 0), 0);

  const categoryLines = tree.flatMap((node) => {
    const seo = getCategorySeo(node.slug);
    const lines = [`- [${seo?.h1 || node.name}](${baseUrl}/categories/${node.path || node.slug}) (${node.product_count || 0} products): ${seo?.description || node.description}`];
    for (const child of node.children || []) {
      const childSeo = getCategorySeo(child.slug);
      lines.push(`  - [${childSeo?.h1 || child.name}](${baseUrl}/categories/${child.path || child.slug}) (${child.product_count || 0})`);
    }
    return lines;
  });

  const facetCounts = new Map<string, number>();
  for (const b of facets.brands || []) {
    const slug = brandToSlug(b.value || '');
    if (slug) facetCounts.set(slug, (facetCounts.get(slug) || 0) + b.count);
  }
  const brandLines = CURATED_BRANDS.filter((b) => (facetCounts.get(b.slug) || 0) > 0).map(
    (b) => `- [${b.name}](${baseUrl}/brands/${b.slug}) (${facetCounts.get(b.slug) || 0} products): ${b.tagline}`,
  );

  const manuals = manualsPayload.manuals || [];
  const englishManuals = manuals.filter((m) => m.language === 'EN');
  const manualLines = (englishManuals.length > 0 ? englishManuals : manuals)
    .slice(0, 35)
    .map(
      (m) =>
        `- [${m.title}](${baseUrl}/manuals/${m.slug}) (${m.brand} ${m.model_code}${m.pages > 0 ? `, ${m.pages}p` : ''}): ${String(m.summary || '').replace(/\s+/g, ' ').trim()}`,
    );

  const lines: string[] = [
    `# ${SITE_NAME}`,
    '',
    `> ${BRAND_DESCRIPTION}`,
    '',
    `Kavten (kavten.com) lists ${total > 0 ? `${total.toLocaleString('en-US')} ` : ''}products across the categories below. Brands carried include ${STORE_BRANDS.join(', ')}. Unbranded and white-label items are listed under the Kavten house label.`,
    '',
    '## How to read this site',
    '- Product pages live at `/products/{product-slug}` and start with a "Key facts" box: power source, build (kit or assembled), recommended age, number of parts, size and weight, followed by the full description, specifications, official PDF manuals (when available), and a product FAQ.',
    '- Category pages live at `/categories/{category-path}` and include a buying guide and FAQ for that type of engine or model.',
    '- Brand hubs live at `/brands/{brand-slug}` with curated brand overviews, compatible products, official manuals, and brand FAQs.',
    '- Official factory PDF operating manuals and starter wiring diagrams live at `/manuals` and individual model pages at `/manuals/{slug}`.',
    '- Long-form technical guides (how engines work, buying advice, kit assembly, wiring, fuel mix, carb tuning, first start, safety and maintenance) live at `/blog/{slug}`.',
    '- Gas and nitro engines burn fuel; Stirling and vacuum engines run on heat; steam engines need a boiler; many metal assembly kits are electric-driven display models. Each product page states which applies.',
    `- Full sitemap index: ${baseUrl}/sitemap.xml`,
    '',
    '## Categories',
    ...(categoryLines.length > 0 ? categoryLines : ['- (category list unavailable)']),
    '',
    ...(brandLines.length > 0 ? ['## Brands', ...brandLines, ''] : []),
    ...(manualLines.length > 0
      ? [
          `## Official Engine Manuals & Wiring Diagrams (${manuals.length} PDFs)`,
          `- Full searchable PDF library: ${baseUrl}/manuals`,
          ...manualLines,
          '',
        ]
      : []),
    ...(guideLines.length > 0 ? ['## Guides', ...guideLines, ''] : []),
    '## Ordering',
    '- Prices are in USD. Payment by PayPal or card at checkout.',
    ...(isCommercePolicyConfirmed(policy)
      ? [
          Number(policy.shipping_rate_amount) > 0
            ? `- Kavten ships worldwide with tracking. Standard shipping is a flat ${Number(policy.shipping_rate_amount).toFixed(2)} ${policy.shipping_currency || 'USD'} per order unless a country-specific rate is shown at checkout.`
            : '- Kavten ships worldwide with tracking. Standard shipping is free unless a country-specific rate is shown at checkout.',
          `- Order handling: ${policy.shipping_handling_time_text}; typical transit: ${policy.shipping_transit_time_text}.`,
          `- Warranty: ${policy.default_warranty_period}.`,
          `- Returns: ${policy.return_window_text} no-reason returns from delivery; ${commercePolicyReturnShippingText(policy)}.`,
        ]
      : ['- Kavten ships worldwide with tracking; the shipping cost for each country is calculated at checkout.']),
    '',
    '## Key pages',
    `- Home: ${baseUrl}/`,
    `- All products: ${baseUrl}/products`,
    `- Shop by brand: ${baseUrl}/brands`,
    `- Official PDF manuals & wiring diagrams: ${baseUrl}/manuals`,
    `- Current deals: ${baseUrl}/deals`,
    `- Guides and blog: ${baseUrl}/blog`,
    `- Community forum (maker Q&A, build logs, troubleshooting): ${baseUrl}/forum`,
    `- Community & help hub: ${baseUrl}/community-help`,
    `- About Kavten: ${baseUrl}/about`,
    `- FAQ: ${baseUrl}/faq`,
    `- Shipping policy: ${baseUrl}/shipping-policy`,
    `- Returns: ${baseUrl}/returns`,
    `- Warranty: ${baseUrl}/warranty-policy`,
    `- Contact: ${baseUrl}/contact (After-sales/Support: service@kavten.com | Sales/Wholesale: sales@kavten.com)`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
