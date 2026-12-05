import { DEFAULT_OG_IMAGES } from '@/lib/seo';
import type { Metadata } from 'next';
import PublicLayout from '@/components/layout/PublicLayout';
import FaqCenterClient from '@/components/pages/FaqCenterClient';
import { generateFAQSchema, generateBreadcrumbSchema } from '@/lib/structured-data';
import { getSiteUrl } from '@/lib/url';
import { buildCategorizedFaqs } from '@/lib/faq-content';
import { getCommercePolicyCached } from '@/services/commerce-policy.server';
import { buildStaticPageMetadata, ensureMetaDescription } from '@/lib/seo';
import { getLocalizedMetadataPaths, resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';
import { localizePublicPath } from '@/lib/i18n/config';
import { translatePublicMessage } from '@/lib/i18n/messages';

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const { locale, canonical, languages } = await getLocalizedMetadataPaths(await resolveRouteLocale(params), '/faq');
  const title = translatePublicMessage(locale, 'faq.title');
  const description = translatePublicMessage(locale, 'faq.description');
  const meta = buildStaticPageMetadata(
    '/faq',
    title,
    description,
    'model engine FAQ, shipping times, order tracking, 30-day returns, warranty RMA, PayPal payment, TOYAN, TECHING, Stirling engine',
  );
  const padded = ensureMetaDescription(description);
  return {
    ...meta,
    alternates: { canonical, languages },
    openGraph: { title: meta.openGraph?.title || title, description: padded, type: 'website', images: DEFAULT_OG_IMAGES, url: canonical },
    twitter: { card: 'summary_large_image', title: meta.twitter?.title || title, description: padded },
    robots: { index: true, follow: true },
  };
}

export default async function FAQPage({ params }: { params: LocaleRouteParams }) {
  const baseUrl = getSiteUrl();
  const locale = await resolveRouteLocale(params);
  const commercePolicy = await getCommercePolicyCached();
  const categorizedFaqs = buildCategorizedFaqs(commercePolicy);

  const faqSchema = generateFAQSchema(locale, commercePolicy);
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: translatePublicMessage(locale, 'common.home'), url: `${baseUrl}${localizePublicPath('/', locale)}` },
    { name: translatePublicMessage(locale, 'faq.title'), url: `${baseUrl}${localizePublicPath('/faq', locale)}` },
  ]);

  const combinedSchema = {
    '@context': 'https://schema.org',
    '@graph': [faqSchema, breadcrumbSchema],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(combinedSchema).replace(/</g, '\\u003c'),
        }}
      />
      <PublicLayout>
        <FaqCenterClient items={categorizedFaqs} />
      </PublicLayout>
    </>
  );
}
