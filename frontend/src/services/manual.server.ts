import type { APIResponse, ProductManualSummary } from '@/types';

export interface PublicManualsPayload {
  manuals: ProductManualSummary[];
  total: number;
  total_all: number;
  model_count: number;
  facets?: {
    doc_types?: Record<string, number>;
    fuel_types?: Record<string, number>;
    brands?: Record<string, number>;
    languages?: Record<string, number>;
  };
}

export interface PublicManualDetailPayload {
  manual: ProductManualSummary;
  related: ProductManualSummary[];
}

export async function getPublicManualsServer(): Promise<PublicManualsPayload> {
  const backendUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${backendUrl}/api/v1/public/manuals`, {
      next: { revalidate: 300, tags: ['manuals'] },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { manuals: [], total: 0, total_all: 0, model_count: 0 };
    }
    const payload = (await response.json()) as APIResponse<PublicManualsPayload>;
    if (payload.success && payload.data && Array.isArray(payload.data.manuals)) {
      return payload.data;
    }
    return { manuals: [], total: 0, total_all: 0, model_count: 0 };
  } catch {
    return { manuals: [], total: 0, total_all: 0, model_count: 0 };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getPublicManualBySlugServer(slug: string): Promise<PublicManualDetailPayload | null> {
  const cleanSlug = String(slug || '').trim();
  if (!cleanSlug) return null;
  const backendUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${backendUrl}/api/v1/public/manuals/${encodeURIComponent(cleanSlug)}`, {
      next: { revalidate: 300, tags: ['manuals', `manual-${cleanSlug}`] },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as APIResponse<PublicManualDetailPayload>;
    if (payload.success && payload.data && payload.data.manual) {
      return {
        manual: payload.data.manual,
        related: Array.isArray(payload.data.related) ? payload.data.related : [],
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
