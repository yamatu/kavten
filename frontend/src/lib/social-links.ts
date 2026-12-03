export interface SocialLinksPublicConfig {
  show_in_footer: boolean;
  x_url: string;
  facebook_url: string;
  instagram_url: string;
  linkedin_url: string;
  youtube_url: string;
  tiktok_url: string;
  whatsapp_url: string;
}

export interface SocialLinkSetting extends SocialLinksPublicConfig {
  id: number;
  created_at?: string;
  updated_at?: string;
}

export type UpdateSocialLinkSettingRequest = SocialLinksPublicConfig;

export const SOCIAL_LINK_URL_KEYS: Array<Exclude<keyof SocialLinksPublicConfig, 'show_in_footer'>> = [
  'x_url',
  'facebook_url',
  'instagram_url',
  'linkedin_url',
  'youtube_url',
  'tiktok_url',
  'whatsapp_url',
];

export function getConfiguredSocialURLs(config?: SocialLinksPublicConfig | null): string[] {
  if (!config) return [];

  return SOCIAL_LINK_URL_KEYS.map((key) => String(config[key] || '').trim()).filter(Boolean);
}
