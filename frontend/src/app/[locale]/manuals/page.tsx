import type { Metadata } from 'next';
import PublicLayout from '@/components/layout/PublicLayout';
import ManualsLibraryClient from '@/components/manuals/ManualsLibraryClient';
import { DEFAULT_OG_IMAGES } from '@/lib/seo';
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
      type: 'website',
      images: DEFAULT_OG_IMAGES,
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

  return (
    <PublicLayout>
      <ManualsLibraryClient
        initialManuals={payload.manuals || []}
        initialQuery={initialQuery}
      />
    </PublicLayout>
  );
}
