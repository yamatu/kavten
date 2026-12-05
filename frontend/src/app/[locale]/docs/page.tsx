import { redirect } from 'next/navigation';
import { localizePublicPath } from '@/lib/i18n/config';
import { resolveRouteLocale, type LocaleRouteParams } from '@/lib/i18n/server';

export default async function DocsRedirectPage({ params }: { params: LocaleRouteParams }) {
  const locale = await resolveRouteLocale(params);
  redirect(localizePublicPath('/manuals', locale));
}
