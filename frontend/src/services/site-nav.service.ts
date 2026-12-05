import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';

export type SiteNavIconKey = 'community' | 'guides' | 'manuals' | 'track' | 'contact' | 'about' | 'link';
export type SiteNavPlacement = 'category_hub' | 'category_pin' | 'hidden';

export interface SiteNavItem {
  key: string;
  label: string;
  description: string;
  href: string;
  icon: SiteNavIconKey | string;
  placement: SiteNavPlacement | string;
  badge: string;
  enabled: boolean;
  sort_order: number;
}

export interface SiteNavConfig {
  hub_label: string;
  hub_subtitle: string;
  items: SiteNavItem[];
}

export const DEFAULT_SITE_NAV_CONFIG: SiteNavConfig = {
  hub_label: 'Community & Help',
  hub_subtitle: 'Community forum, build guides, parcel tracking & direct support',
  items: [
    {
      key: 'community',
      label: 'Community',
      description: 'Join engine builders, share runs & get advice',
      href: '/forum',
      icon: 'community',
      placement: 'category_hub',
      badge: 'Forum',
      enabled: true,
      sort_order: 10,
    },
    {
      key: 'guides',
      label: 'Guides',
      description: 'Assembly tutorials, tuning tips & fuel setup',
      href: '/blog',
      icon: 'guides',
      placement: 'category_hub',
      badge: '',
      enabled: true,
      sort_order: 20,
    },
    {
      key: 'manuals',
      label: 'Manuals',
      description: 'Search & download official engine PDF manuals & wiring diagrams',
      href: '/manuals',
      icon: 'manuals',
      placement: 'category_hub',
      badge: 'PDF',
      enabled: true,
      sort_order: 25,
    },
    {
      key: 'track_order',
      label: 'Track Order',
      description: 'Check real-time worldwide shipping & parcel status',
      href: '/track-order',
      icon: 'track',
      placement: 'category_hub',
      badge: 'Tracking',
      enabled: true,
      sort_order: 30,
    },
    {
      key: 'contact',
      label: 'Contact Us',
      description: 'Direct support for orders, spare parts & quotes',
      href: '/contact',
      icon: 'contact',
      placement: 'category_hub',
      badge: '',
      enabled: true,
      sort_order: 40,
    },
    {
      key: 'about',
      label: 'About Us',
      description: 'Our workshop, quality testing & brand story',
      href: '/about',
      icon: 'about',
      placement: 'category_hub',
      badge: '',
      enabled: true,
      sort_order: 50,
    },
  ],
};

export class SiteNavService {
  static async getPublic(): Promise<SiteNavConfig> {
    const res = await apiClient.get<APIResponse<SiteNavConfig>>('/public/site-nav');
    if (res.data.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to load site navigation');
  }

  static async getAdmin(): Promise<SiteNavConfig> {
    const res = await apiClient.get<APIResponse<SiteNavConfig>>('/admin/site-nav');
    if (res.data.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to load site navigation');
  }

  static async updateAdmin(payload: SiteNavConfig): Promise<SiteNavConfig> {
    const res = await apiClient.put<APIResponse<SiteNavConfig>>('/admin/site-nav', payload);
    if (res.data.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data.message || res.data.error || 'Failed to save site navigation');
  }
}

export default SiteNavService;
