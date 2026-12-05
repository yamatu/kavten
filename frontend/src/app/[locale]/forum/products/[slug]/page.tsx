import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';
import { DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_PATH, SITE_NAME, withSiteName } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import ForumProductBoardClient from '@/components/forum/ForumProductBoardClient';
import {
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumPostPage,
  type ForumProductHub,
} from '@/services/forum.service';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string; locale?: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pick(v: string | string[] | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

async function loadProductHub(slug: string): Promise<ForumProductHub | null> {
  try {
    return await ForumService.productHub(decodeURIComponent(slug));
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const hub = await loadProductHub(slug);
  if (!hub) return { title: 'Product discussion not found', robots: { index: false, follow: false } };

  const base = getSiteUrl();
  const canonical = `${base}${forumProductHubPath(hub)}`;
  const q = pick(sp.q);
  const page = Number.parseInt(pick(sp.page) || '1', 10) || 1;
  const title = `${hub.name} Discussions & Builds - Model Engine Forum`;
  const description =
    hub.topic_count > 0
      ? `Read ${hub.topic_count} community topics and ${hub.reply_count} replies for ${hub.name}: setup tips, troubleshooting, and build showcases on Kavten.`
      : `Dedicated community discussion board for ${hub.name}. Ask setup questions, share build logs, and connect with fellow makers on Kavten.`;

  const images = hub.image_url
    ? [{ url: hub.image_url.startsWith('http') ? hub.image_url : `${base}${hub.image_url}` }]
    : DEFAULT_OG_IMAGES;

  return {
    title,
    description,
    // Keep thin empty boards out of search index until they have at least one approved topic.
    robots:
      hub.topic_count === 0 || q || page > 1 || pick(sp.sort) || pick(sp.type)
        ? { index: false, follow: true }
        : { index: true, follow: true },
    alternates: { canonical },
    openGraph: { title: withSiteName(title), description, type: 'website', url: canonical, images },
    twitter: { card: 'summary_large_image', title: withSiteName(title), description, images: [DEFAULT_OG_IMAGE_PATH] },
  };
}

export default async function ForumProductBoardPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const hub = await loadProductHub(slug);
  if (!hub) notFound();

  const canonicalPath = forumProductHubPath(hub);
  const requestedSeg = decodeURIComponent(slug);
  const canonicalSeg = (hub.slug || hub.sku || String(hub.id)).trim();
  if (requestedSeg !== canonicalSeg) {
    permanentRedirect(canonicalPath);
  }

  const postType = pick(sp.type);
  const q = pick(sp.q);
  const sort = pick(sp.sort);
  const page = Math.max(1, Number.parseInt(pick(sp.page) || '1', 10) || 1);

  let initial: ForumPostPage = { posts: [], total: 0, page, page_size: 20 };
  try {
    initial = await ForumService.posts({
      product_id: hub.id,
      post_type: postType || undefined,
      q: q || undefined,
      sort: sort || undefined,
      page,
      page_size: 20,
      include_related: true,
    });
  } catch {
    // render gracefully
  }

  const base = getSiteUrl();
  const url = `${base}${canonicalPath}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${hub.name} Discussions`,
      url,
      isPartOf: { '@type': 'WebSite', '@id': `${base}/#website`, name: SITE_NAME, url: base },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: initial.posts.slice(0, 20).map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${base}${forumTopicPath(p)}`,
          name: p.title,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: base },
        { '@type': 'ListItem', position: 2, name: 'Model Engine Forum', item: `${base}/forum` },
        { '@type': 'ListItem', position: 3, name: 'Product Discussions', item: `${base}/forum/products` },
        { '@type': 'ListItem', position: 4, name: hub.name, item: url },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />
      <Suspense fallback={null}>
        <ForumProductBoardClient
          product={hub}
          initial={initial}
          activePostType={postType}
          query={q}
          sort={sort}
        />
      </Suspense>
    </>
  );
}
