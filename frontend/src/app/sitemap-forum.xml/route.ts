import { NextResponse } from 'next/server';
import { getRequestBaseUrl } from '@/lib/request-url';
import { ForumService } from '@/services/forum.service';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function GET() {
  const baseUrl = await getRequestBaseUrl();
  let topics: Array<{ id: number; slug: string; updated_at: string }> = [];
  try {
    topics = await ForumService.sitemap();
  } catch (error) {
    console.error('Error generating forum sitemap:', error);
    return new NextResponse('Sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '300' },
    });
  }
  const latest = topics.map((t) => new Date(t.updated_at).getTime()).filter(Number.isFinite);
  const urls = [
    `  <url>\n    <loc>${baseUrl}/forum</loc>${latest.length ? `\n    <lastmod>${new Date(Math.max(...latest)).toISOString()}</lastmod>` : ''}\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`,
    ...topics.map((t) => {
      const lastmod = Number.isFinite(new Date(t.updated_at).getTime()) ? `\n    <lastmod>${new Date(t.updated_at).toISOString()}</lastmod>` : '';
      return `  <url>\n    <loc>${xmlEscape(`${baseUrl}/forum/${t.id}-${t.slug || 'topic'}`)}</loc>${lastmod}\n    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>`;
    }),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
  return new NextResponse(xml, { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
}
