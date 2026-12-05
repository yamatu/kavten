import type { Metadata } from 'next';
import PublicLayout from '@/components/layout/PublicLayout';
import CommunityHelpHubView from '@/components/pages/CommunityHelpHubView';
import { DEFAULT_OG_IMAGES } from '@/lib/seo';
import { getLocalizedMetadataPaths, resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { getPublicSiteNav } from '@/services/site-nav.server';
import { getPublicSocialMediaSettings } from '@/services/social-media.server';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const { canonical, languages } = await getLocalizedMetadataPaths(await resolveRouteLocale(params), '/community-help');
  const title = 'Community & Help | Kavten Model Engines';
  const description =
    'Explore the Kavten builders community forum, working model engine assembly guides, real-time worldwide parcel tracking, direct support, and our workshop story.';
  return {
    title: { absolute: title },
    description,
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

export default async function CommunityHelpPage() {
  const [initialNav, socialMedia] = await Promise.all([
    getPublicSiteNav(),
    getPublicSocialMediaSettings(),
  ]);

  return (
    <PublicLayout>
      <CommunityHelpHubView
        initialNav={initialNav}
        initialWhatsAppUrl={socialMedia?.whatsapp_url || ''}
      />
    </PublicLayout>
  );
}
