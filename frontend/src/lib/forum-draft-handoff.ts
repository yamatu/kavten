import type { ForumPostType } from '@/services/forum.service';

const HANDOFF_KEY = 'kavten_forum_handoff_v1';
const HANDOFF_TTL_MS = 30 * 60 * 1000;

export interface ForumComposerHandoff {
  title: string;
  postType: ForumPostType;
  content: string;
  images: string[];
  engineSpec?: string;
  productId?: number | null;
  categorySlug?: string;
  savedAt: number;
}

export function saveForumComposerHandoff(draft: Omit<ForumComposerHandoff, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: ForumComposerHandoff = {
      title: draft.title || '',
      postType: draft.postType || 'question',
      content: draft.content || '',
      images: Array.isArray(draft.images) ? draft.images : [],
      engineSpec: draft.engineSpec || '',
      productId: draft.productId ?? null,
      categorySlug: draft.categorySlug || '',
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function consumeForumComposerHandoff(): ForumComposerHandoff | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(HANDOFF_KEY);
    const parsed = JSON.parse(raw) as Partial<ForumComposerHandoff>;
    if (typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > HANDOFF_TTL_MS) {
      return null;
    }
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      postType: parsed.postType || 'question',
      content: typeof parsed.content === 'string' ? parsed.content : '',
      images: Array.isArray(parsed.images) ? parsed.images.filter((x): x is string => typeof x === 'string') : [],
      engineSpec: typeof parsed.engineSpec === 'string' ? parsed.engineSpec : '',
      productId: typeof parsed.productId === 'number' ? parsed.productId : null,
      categorySlug: typeof parsed.categorySlug === 'string' ? parsed.categorySlug : '',
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}
