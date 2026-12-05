import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_PATH, SITE_NAME, withSiteName } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import ForumProductHubsClient from '@/components/forum/ForumProductHubsClient';
import { ForumService, forumProductHubPath, type ForumProductHubPage } from '@/services/forum.service';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pick(v: string | string[] | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const q = pick(sp.q);
  const page = Number.parseInt(pick(sp.page) || '1', 10) || 1;
  const base = getSiteUrl();
  const canonical = `${base}/forum/products`;
  const title = 'Product Discussions - Model Engine Forum';
  const description =
    'Browse dedicated discussion boards for every Kavten model engine and kit. Find build logs, tuning tips, and troubleshooting threads grouped by product.';
  return {
    title,
    description,
    robots: q || page > 1 ? { index: false, follow: true } : { index: true, follow: true },
    alternates: { canonical },
    openGraph: { title: withSiteName(title), description, type: 'website', url: canonical, images: DEFAULT_OG_IMAGES },
    twitter: { card: 'summary_large_image', title: withSiteName(title), description, images: [DEFAULT_OG_IMAGE_PATH] },
  };
}

export default async function ForumProductHubsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp.q);
  const rawScope = pick(sp.scope);
  const rawSort = pick(sp.sort);
  const page = Math.max(1, Number.parseInt(pick(sp.page) || '1', 10) || 1);
  const sort: 'active' | 'topics' | 'name' =
    rawSort === 'topics' || rawSort === 'name' ? rawSort : 'active';

  let scope: 'active' | 'all' = rawScope === 'all' || q ? 'all' : 'active';
  let initial: ForumProductHubPage = {
    products: [],
    total: 0,
    page,
    page_size: 24,
    active_hub_count: 0,
    total_product_topics: 0,
  };

  try {
    initial = await ForumService.productHubs({
      q: q || undefined,
      only_active: q ? false : scope === 'active',
      sort,
      page,
      page_size: 24,
    });
    // If no products have discussions yet and the user landed on the default view, gracefully show All Models so the page feels alive.
    if (!q && scope === 'active' && initial.active_hub_count === 0 && rawScope !== 'active') {
      scope = 'all';
      initial = await ForumService.productHubs({
        only_active: false,
        sort,
        page,
        page_size: 24,
      });
    }
  } catch {
    // render gracefully
  }

  const base = getSiteUrl();
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Product Discussions - Kavten Model Engine Forum',
    url: `${base}/forum/products`,
    isPartOf: { '@type': 'WebSite', '@id': `${base}/#website`, name: SITE_NAME, url: base },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: initial.products.slice(0, 24).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${base}${forumProductHubPath(p)}`,
        name: `${p.name} Discussions`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />
      <Suspense fallback={null}>
        <ForumProductHubsClient
          initial={initial}
          initialQuery={q}
          initialScope={scope}
          initialSort={sort}
        />
      </Suspense>
    </>
  );
}
