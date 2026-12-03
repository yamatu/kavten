import type { SocialMediaSettings } from '@/types';

export type SocialMediaURLKey =
  | 'x_url'
  | 'facebook_url'
  | 'instagram_url'
  | 'linkedin_url'
  | 'youtube_url'
  | 'tiktok_url'
  | 'whatsapp_url';

export const SOCIAL_MEDIA_URL_KEYS: SocialMediaURLKey[] = [
  'x_url',
  'facebook_url',
  'instagram_url',
  'linkedin_url',
  'youtube_url',
  'tiktok_url',
  'whatsapp_url',
];

/** WhatsApp is a chat entry point, not a `sameAs` profile, so it is excluded from SEO data. */
const SAME_AS_EXCLUDED_KEYS: SocialMediaURLKey[] = ['whatsapp_url'];

export function getSocialMediaURLs(settings?: SocialMediaSettings | null): string[] {
  if (!settings) return [];

  return [...new Set(
    SOCIAL_MEDIA_URL_KEYS
      .filter((key) => !SAME_AS_EXCLUDED_KEYS.includes(key))
      .map((key) => String(settings[key] || '').trim())
      .filter((value) => /^https?:\/\//i.test(value)),
  )];
}
