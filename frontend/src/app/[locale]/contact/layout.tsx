import { DEFAULT_OG_IMAGES } from '@/lib/seo';
import type { Metadata } from 'next';
import { getLocalizedMetadataPaths, resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { translatePublicMessage } from '@/lib/i18n/messages';
import { withSiteName } from '@/lib/seo';

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const { locale, canonical, languages } = await getLocalizedMetadataPaths(await resolveRouteLocale(params), '/contact');
  const title = translatePublicMessage(locale, 'contact.title');
  const description = locale === 'en'
    ? 'Contact Kavten for model engines, Stirling and steam kits, RC vehicles, spare parts, and order support.'
    : translatePublicMessage(locale, 'contact.description');
  return {
    title,
    description,
    keywords: 'contact Kavten, model engine support, RC parts inquiry, engine spare parts, order help',
    alternates: { canonical, languages },
    openGraph: { title: withSiteName(title), description, type: 'website', images: DEFAULT_OG_IMAGES, url: canonical },
  };
}

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
