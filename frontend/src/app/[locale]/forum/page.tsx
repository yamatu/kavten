import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_PATH, SITE_NAME, withSiteName } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import ForumHomeClient from '@/components/forum/ForumHomeClient';
import {
  ForumService,
  forumTopicPath,
  type ForumCategory,
  type ForumPostPage,
  type ForumProductHubPage,
  type ForumPublicConfig,
} from '@/services/forum.service';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pick(v: string | string[] | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

async function loadCategories(): Promise<ForumCategory[]> {
  try {
    return await ForumService.categories();
  } catch {
    return [];
  }
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const category = pick(sp.category);
  const q = pick(sp.q);
  const page = Number.parseInt(pick(sp.page) || '1', 10) || 1;
  const cat = category ? (await loadCategories()).find((c) => c.slug === category) : undefined;
  const base = getSiteUrl();
  const canonical = cat ? `${base}/forum?category=${cat.slug}` : `${base}/forum`;
  const title = cat ? `${cat.name} - Model Engine Forum` : 'Model Engine Forum & Community';
  const description = cat?.description
    ? `${cat.description} Join the Kavten model engine community.`
    : 'Kavten community forum for model engine makers: Stirling and steam engines, nitro and gasoline engines, RC builds, 3D metal kits, setup help and build showcases.';
  return {
    title,
    description,
    // Searches, pages > 1 and sort variants repeat listing content: crawlable, not indexable.
    robots: q || page > 1 || pick(sp.sort) ? { index: false, follow: true } : { index: true, follow: true },
    alternates: { canonical },
    openGraph: { title: withSiteName(title), description, type: 'website', url: canonical, images: DEFAULT_OG_IMAGES },
    twitter: { card: 'summary_large_image', title: withSiteName(title), description, images: [DEFAULT_OG_IMAGE_PATH] },
  };
}

export default async function ForumPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const category = pick(sp.category);
  const postType = pick(sp.type);
  const q = pick(sp.q);
  const sort = pick(sp.sort);
  const page = Math.max(1, Number.parseInt(pick(sp.page) || '1', 10) || 1);

  const [categories, initialConfig, initialProductHubs] = await Promise.all([
    loadCategories(),
    ForumService.config().catch((): ForumPublicConfig | undefined => undefined),
    ForumService.productHubs({ only_active: true, sort: 'active', limit: 6 }).catch(
      (): ForumProductHubPage | undefined => undefined
    ),
  ]);
  let initial: ForumPostPage = { posts: [], total: 0, page, page_size: 20 };
  try {
    initial = await ForumService.posts({
      category: category || undefined,
      post_type: postType || undefined,
      q: q || undefined,
      sort: sort || undefined,
      page,
      page_size: 20,
    });
  } catch {
    // render an empty forum rather than failing the page
  }

  const base = getSiteUrl();
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Kavten Model Engine Forum',
    url: `${base}/forum`,
    isPartOf: { '@type': 'WebSite', '@id': `${base}/#website`, name: SITE_NAME, url: base },
    publisher: { '@type': 'Organization', '@id': `${base}/#organization`, name: SITE_NAME, url: base },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: initial.posts.slice(0, 20).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${base}${forumTopicPath(p)}`,
        name: p.title,
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <Suspense fallback={null}>
        <ForumHomeClient
          categories={categories}
          initial={initial}
          initialConfig={initialConfig}
          initialProductHubs={initialProductHubs}
          activeCategory={category}
          activePostType={postType}
          query={q}
          sort={sort}
        />
      </Suspense>
    </>
  );
}
