import type { Metadata } from 'next';
import PublicLayout from '@/components/layout/PublicLayout';
import ManualsLibraryClient from '@/components/manuals/ManualsLibraryClient';
import { DEFAULT_OG_IMAGES, SITE_NAME } from '@/lib/seo';
import { getSiteUrl } from '@/lib/url';
import { getLocalizedMetadataPaths, resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { getPublicManualsServer } from '@/services/manual.server';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const { canonical, languages } = await getLocalizedMetadataPaths(await resolveRouteLocale(params), '/manuals');
  const title = 'Engine Manuals & Wiring Diagrams (PDF) | Kavten Model Engines';
  const description =
    'Search by model number and download official TOYAN & HOWIN model engine PDF operating manuals, starter kit wiring diagrams, exploded views, and parts lists.';
  return {
    title: { absolute: title },
    description,
    keywords:
      'TOYAN manual PDF, FS-V800WGPC manual, FS-L400BGC manual, FS-L200GC wiring diagram, FS-L200AC ST-NF2 manual, RS-L200 rotary manual, HOWIN L6-210 manual, model engine PDF download',
    alternates: { canonical, languages },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: 'website',
      images: DEFAULT_OG_IMAGES,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: DEFAULT_OG_IMAGES.map((img) => img.url),
    },
  };
}

export default async function ManualsPage({
  searchParams,
}: {
  params: LocaleRouteParams;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [payload, sp] = await Promise.all([getPublicManualsServer(), searchParams]);
  const initialQuery = typeof sp.q === 'string' ? sp.q.trim() : '';
  const manuals = payload.manuals || [];
  const baseUrl = getSiteUrl();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${baseUrl}/manuals#webpage`,
        url: `${baseUrl}/manuals`,
        name: 'Official Model Engine PDF Manuals & Wiring Diagrams',
        description:
          'Download official TOYAN and HOWIN working model engine PDF operating manuals, CDI & glow plug wiring diagrams, exploded views, and parts lists.',
        isPartOf: { '@id': `${baseUrl}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: manuals.length,
          itemListElement: manuals.map((m, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: m.title,
            url: `${baseUrl}/manuals/${m.slug}`,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'PDF Manuals', item: `${baseUrl}/manuals` },
        ],
      },
    ],
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ManualsLibraryClient
        initialManuals={manuals}
        initialQuery={initialQuery}
      />
    </PublicLayout>
  );
}
