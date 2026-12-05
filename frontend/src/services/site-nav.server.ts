import type { APIResponse } from '@/types';
import {
  DEFAULT_SITE_NAV_CONFIG,
  type SiteNavConfig,
} from './site-nav.service';

export async function getPublicSiteNav(options?: { fresh?: boolean }): Promise<SiteNavConfig> {
  const backendUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const endpoint = `${backendUrl}/api/v1/public/site-nav`;
    const response = options?.fresh
      ? await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      : await fetch(endpoint, { next: { revalidate: 300, tags: ['site-nav'] }, signal: controller.signal });
    if (!response.ok) return DEFAULT_SITE_NAV_CONFIG;

    const payload = (await response.json()) as APIResponse<SiteNavConfig>;
    if (payload.success && payload.data && Array.isArray(payload.data.items)) {
      return payload.data;
    }
    return DEFAULT_SITE_NAV_CONFIG;
  } catch {
    return DEFAULT_SITE_NAV_CONFIG;
  } finally {
    clearTimeout(timeoutId);
  }
}
