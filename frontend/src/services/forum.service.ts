import { apiClient } from '@/lib/api';
import type { APIResponse } from '@/types';

export type ForumStatus = 'pending' | 'approved' | 'rejected' | 'hidden';

export interface ForumAuthor {
  id: number;
  type: 'member' | 'staff';
  display_name: string;
  avatar_url: string;
  email?: string;
  forum_banned?: boolean;
}

export interface ForumCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  post_count: number;
}

export interface ForumPost {
  id: number;
  category_id: number;
  category?: ForumCategory;
  customer_id?: number;
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  images: string;
  image_list: string[];
  cover_image?: string;
  product_id?: number | null;
  status: ForumStatus;
  reject_reason?: string;
  is_pinned: boolean;
  is_locked: boolean;
  like_count: number;
  reply_count: number;
  view_count: number;
  last_reply_at?: string | null;
  edited_at?: string | null;
  created_at: string;
  updated_at: string;
  author: ForumAuthor;
  liked_by_me?: boolean;
  is_mine?: boolean;
  open_reports?: number;
  pending_replies?: number;
}

export interface ForumReply {
  id: number;
  post_id: number;
  customer_id?: number;
  content: string;
  image_list: string[];
  status: ForumStatus;
  reject_reason?: string;
  like_count: number;
  edited_at?: string | null;
  created_at: string;
  author: ForumAuthor;
  liked_by_me?: boolean;
  is_mine?: boolean;
  post_title?: string;
  open_reports?: number;
}

export interface ForumThread {
  post: ForumPost;
  replies: ForumReply[];
  product?: Array<{ id: number; sku: string; slug: string; name: string; price: number; image_urls?: string }>;
}

export interface ForumPostPage {
  posts: ForumPost[];
  total: number;
  page: number;
  page_size: number;
}

export interface ForumPostInput {
  category_id: number;
  title: string;
  content: string;
  images: string[];
  product_id?: number | null;
}

export function forumTopicPath(post: Pick<ForumPost, 'id' | 'slug'>): string {
  return `/forum/${post.id}-${post.slug || 'topic'}`;
}

/** Parses "/forum/123-some-title" style segments. */
export function parseForumTopicId(segment: string): number | null {
  const m = /^(\d+)(?:-|$)/.exec(segment || '');
  return m ? Number(m[1]) : null;
}

function unwrap<T>(res: { data: APIResponse<T> }, fallback: string): T {
  if (res.data.success && res.data.data !== undefined) return res.data.data as T;
  throw new Error(res.data.message || fallback);
}

export const ForumService = {
  async categories(): Promise<ForumCategory[]> {
    return (unwrap(await apiClient.get<APIResponse<ForumCategory[]>>('/forum/categories'), 'Failed to load categories')) || [];
  },
  async posts(params: { category?: string; q?: string; sort?: string; page?: number; page_size?: number; product_id?: number }): Promise<ForumPostPage> {
    return unwrap(await apiClient.get<APIResponse<ForumPostPage>>('/forum/posts', { params }), 'Failed to load topics');
  },
  async thread(id: number, countView = false): Promise<ForumThread> {
    return unwrap(
      await apiClient.get<APIResponse<ForumThread>>(`/forum/posts/${id}`, { params: countView ? { count_view: 1 } : {}, silentStatuses: [404] }),
      'Topic not found'
    );
  },
  async sitemap(): Promise<Array<{ id: number; slug: string; updated_at: string }>> {
    return unwrap(await apiClient.get<APIResponse<Array<{ id: number; slug: string; updated_at: string }>>>('/forum/sitemap'), 'Failed') || [];
  },
  async myPosts(): Promise<ForumPost[]> {
    return unwrap(await apiClient.get<APIResponse<ForumPost[]>>('/customer/forum/my-posts'), 'Failed to load your topics') || [];
  },
  async createPost(input: ForumPostInput): Promise<{ post: ForumPost; message: string }> {
    const res = await apiClient.post<APIResponse<ForumPost>>('/customer/forum/posts', input);
    return { post: unwrap(res, 'Failed to create topic'), message: res.data.message || '' };
  },
  async updatePost(id: number, input: ForumPostInput): Promise<{ status: ForumStatus }> {
    return unwrap(await apiClient.put<APIResponse<{ status: ForumStatus }>>(`/customer/forum/posts/${id}`, input), 'Failed to update topic');
  },
  async deletePost(id: number): Promise<void> {
    await apiClient.delete(`/customer/forum/posts/${id}`);
  },
  async reply(postId: number, content: string, images: string[]): Promise<{ reply: ForumReply; message: string }> {
    const res = await apiClient.post<APIResponse<ForumReply>>(`/customer/forum/posts/${postId}/replies`, { content, images });
    return { reply: unwrap(res, 'Failed to post reply'), message: res.data.message || '' };
  },
  async updateReply(id: number, content: string, images: string[]): Promise<{ status: ForumStatus }> {
    return unwrap(await apiClient.put<APIResponse<{ status: ForumStatus }>>(`/customer/forum/replies/${id}`, { content, images }), 'Failed to update reply');
  },
  async deleteReply(id: number): Promise<void> {
    await apiClient.delete(`/customer/forum/replies/${id}`);
  },
  async toggleLike(targetType: 'post' | 'reply', targetId: number): Promise<{ liked: boolean; like_count: number }> {
    return unwrap(
      await apiClient.post<APIResponse<{ liked: boolean; like_count: number }>>('/customer/forum/like', { target_type: targetType, target_id: targetId }),
      'Failed'
    );
  },
  async report(targetType: 'post' | 'reply', targetId: number, reason: string): Promise<void> {
    await apiClient.post('/customer/forum/report', { target_type: targetType, target_id: targetId, reason });
  },
  async uploadImage(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const res = await apiClient.post<APIResponse<{ url: string }>>('/customer/forum/images', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return unwrap(res, 'Upload failed').url;
  },
};

// ----- admin -----

export interface ForumSettings {
  enabled: boolean;
  posts_need_approval: boolean;
  replies_need_approval: boolean;
  blocked_words: string;
}

export interface ForumReport {
  id: number;
  customer_id: number;
  target_type: 'post' | 'reply';
  target_id: number;
  reason: string;
  status: string;
  created_at: string;
  reporter: string;
  snippet: string;
  post_id: number;
}

export interface ForumStats {
  pending_posts: number;
  pending_replies: number;
  open_reports: number;
  total_posts: number;
  total_replies: number;
}

export const ForumAdminService = {
  async stats(): Promise<ForumStats> {
    return unwrap(await apiClient.get<APIResponse<ForumStats>>('/admin/forum/stats'), 'Failed');
  },
  async categories(): Promise<ForumCategory[]> {
    return unwrap(await apiClient.get<APIResponse<ForumCategory[]>>('/admin/forum/categories'), 'Failed') || [];
  },
  async saveCategory(cat: Partial<ForumCategory>): Promise<ForumCategory> {
    const body = { name: cat.name, slug: cat.slug, description: cat.description, sort_order: cat.sort_order || 0, is_active: cat.is_active };
    const res = cat.id
      ? await apiClient.put<APIResponse<ForumCategory>>(`/admin/forum/categories/${cat.id}`, body)
      : await apiClient.post<APIResponse<ForumCategory>>('/admin/forum/categories', body);
    return unwrap(res, 'Failed to save category');
  },
  async deleteCategory(id: number): Promise<void> {
    await apiClient.delete(`/admin/forum/categories/${id}`);
  },
  async posts(params: Record<string, string | number | undefined>): Promise<ForumPostPage> {
    return unwrap(await apiClient.get<APIResponse<ForumPostPage>>('/admin/forum/posts', { params }), 'Failed');
  },
  async thread(id: number): Promise<{ post: ForumPost; replies: ForumReply[]; reports: ForumReport[] }> {
    return unwrap(await apiClient.get<APIResponse<{ post: ForumPost; replies: ForumReply[]; reports: ForumReport[] }>>(`/admin/forum/posts/${id}`), 'Failed');
  },
  async createPost(input: Partial<ForumPostInput> & { is_pinned?: boolean; is_locked?: boolean }): Promise<ForumPost> {
    return unwrap(await apiClient.post<APIResponse<ForumPost>>('/admin/forum/posts', input), 'Failed');
  },
  async updatePost(id: number, patch: Record<string, unknown>): Promise<ForumPost> {
    return unwrap(await apiClient.put<APIResponse<ForumPost>>(`/admin/forum/posts/${id}`, patch), 'Failed');
  },
  async bulkPosts(ids: number[], status: ForumStatus, reject_reason = ''): Promise<void> {
    await apiClient.post('/admin/forum/posts/bulk-status', { ids, status, reject_reason });
  },
  async deletePost(id: number): Promise<void> {
    await apiClient.delete(`/admin/forum/posts/${id}`);
  },
  async replies(params: Record<string, string | number | undefined>): Promise<{ replies: ForumReply[]; total: number; page: number; page_size: number }> {
    return unwrap(await apiClient.get<APIResponse<{ replies: ForumReply[]; total: number; page: number; page_size: number }>>('/admin/forum/replies', { params }), 'Failed');
  },
  async staffReply(postId: number, content: string, images: string[] = []): Promise<void> {
    await apiClient.post(`/admin/forum/posts/${postId}/replies`, { content, images });
  },
  async updateReply(id: number, patch: Record<string, unknown>): Promise<void> {
    await apiClient.put(`/admin/forum/replies/${id}`, patch);
  },
  async bulkReplies(ids: number[], status: ForumStatus): Promise<void> {
    await apiClient.post('/admin/forum/replies/bulk-status', { ids, status });
  },
  async deleteReply(id: number): Promise<void> {
    await apiClient.delete(`/admin/forum/replies/${id}`);
  },
  async reports(status = 'open'): Promise<ForumReport[]> {
    return unwrap(await apiClient.get<APIResponse<ForumReport[]>>('/admin/forum/reports', { params: { status } }), 'Failed') || [];
  },
  async resolveReport(id: number): Promise<void> {
    await apiClient.put(`/admin/forum/reports/${id}/resolve`);
  },
  async settings(): Promise<ForumSettings> {
    return unwrap(await apiClient.get<APIResponse<ForumSettings>>('/admin/forum/settings'), 'Failed');
  },
  async saveSettings(s: Partial<ForumSettings>): Promise<ForumSettings> {
    return unwrap(await apiClient.put<APIResponse<ForumSettings>>('/admin/forum/settings', s), 'Failed');
  },
  async updateMember(id: number, patch: { forum_banned?: boolean; display_name?: string; clear_avatar?: boolean }): Promise<void> {
    await apiClient.put(`/admin/forum/members/${id}`, patch);
  },
};
