import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';
import { DEFAULT_OG_IMAGES, SITE_NAME, withSiteName } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import ForumTopicClient from '@/components/forum/ForumTopicClient';
import { ForumService, forumTopicPath, parseForumTopicId, type ForumThread } from '@/services/forum.service';

export const dynamic = 'force-dynamic';

type Params = Promise<{ topic: string; locale?: string }>;

async function loadThread(segment: string): Promise<ForumThread | null> {
  const id = parseForumTopicId(segment);
  if (!id) return null;
  try {
    // Forward only the visitor's own member session so authors can open their
    // topic while it is still awaiting review. Everyone else sees approved topics.
    const token = (await cookies()).get('customer_token')?.value;
    if (token) {
      const res = await apiClient.get<APIResponse<ForumThread>>(`/forum/posts/${id}`, {
        headers: { Cookie: `customer_token=${token}` },
        silentStatuses: [404],
      });
      return res.data.success && res.data.data ? res.data.data : null;
    }
    const t = await ForumService.thread(id);
    return t.post.status === 'approved' ? t : null;
  } catch {
    return null;
  }
}

function summary(text: string, n = 158): string {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

function absolute(base: string, src: string): string {
  return src.startsWith('http') ? src : `${base}${src}`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { topic } = await params;
  const thread = await loadThread(topic);
  if (!thread) return { title: 'Topic not found', robots: { index: false, follow: false } };
  const base = getSiteUrl();
  const { post } = thread;
  const url = `${base}${forumTopicPath(post)}`;
  const description = summary(post.content);
  const images = post.image_list.length > 0 ? post.image_list.slice(0, 1).map((src) => ({ url: absolute(base, src) })) : DEFAULT_OG_IMAGES;
  return {
    title: `${post.title} - Kavten Forum`,
    description,
    alternates: { canonical: url },
    // Thin topics (no replies and short body) stay out of the index until they gain substance.
    robots: post.status !== 'approved' || (post.reply_count === 0 && post.content.length < 200) ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title: withSiteName(post.title), description, type: 'article', url, images, publishedTime: post.created_at, modifiedTime: post.updated_at },
    twitter: { card: 'summary_large_image', title: withSiteName(post.title), description },
  };
}

export default async function ForumTopicPage({ params }: { params: Params }) {
  const { topic } = await params;
  const thread = await loadThread(topic);
  if (!thread) notFound();
  const { post, replies } = thread;
  const canonicalPath = forumTopicPath(post);
  if (`/forum/${topic}` !== canonicalPath) permanentRedirect(canonicalPath);

  const base = getSiteUrl();
  const url = `${base}${canonicalPath}`;
  const person = (a: { display_name: string; type: string }) =>
    a.type === 'staff'
      ? { '@type': 'Organization', name: SITE_NAME, url: base }
      : { '@type': 'Person', name: a.display_name };
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'DiscussionForumPosting',
      '@id': url,
      mainEntityOfPage: url,
      url,
      headline: post.title,
      text: post.content,
      image: post.image_list.map((src) => absolute(base, src)),
      datePublished: post.created_at,
      dateModified: post.edited_at || post.updated_at,
      author: person(post.author),
      articleSection: post.category?.name,
      isPartOf: { '@type': 'WebPage', url: `${base}/forum` },
      interactionStatistic: [
        { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: post.like_count },
        { '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: replies.length },
        { '@type': 'InteractionCounter', interactionType: 'https://schema.org/ViewAction', userInteractionCount: post.view_count },
      ],
      comment: replies.slice(0, 50).map((r) => ({
        '@type': 'Comment',
        url: `${url}#reply-${r.id}`,
        text: r.content,
        datePublished: r.created_at,
        author: person(r.author),
        interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: r.like_count },
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: base },
        { '@type': 'ListItem', position: 2, name: 'Forum', item: `${base}/forum` },
        ...(post.category ? [{ '@type': 'ListItem', position: 3, name: post.category.name, item: `${base}/forum?category=${post.category.slug}` }] : []),
        { '@type': 'ListItem', position: post.category ? 4 : 3, name: post.title, item: url },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <ForumTopicClient initial={thread} />
    </>
  );
}
