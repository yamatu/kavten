import { apiClient } from '@/lib/api';
import { APIResponse } from '@/types';

export interface ManualProductRef {
  product_id: number;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  price: number;
  image_url: string;
}

export interface AdminManualItem {
  id: number;
  slug: string;
  title: string;
  brand: string;
  model_code: string;
  model_group: string;
  aliases: string;
  doc_type: string;
  fuel_type: string;
  language: string;
  pages: number;
  file_size_bytes: number;
  file_url: string;
  download_url: string;
  summary: string;
  key_specs?: Record<string, string>;
  download_count: number;
  sort_order: number;
  is_active: boolean;
  products?: ManualProductRef[];
}

export interface AdminManualUpsertInput {
  slug?: string;
  title: string;
  brand?: string;
  model_code: string;
  model_group?: string;
  aliases?: string;
  doc_type?: string;
  fuel_type?: string;
  language?: string;
  pages?: number;
  file_size_bytes?: number;
  file_url: string;
  summary?: string;
  key_specs?: Record<string, string>;
  sort_order?: number;
  is_active?: boolean;
  product_ids?: number[];
}

export interface ManualPDFUploadResult {
  file_url: string;
  file_name: string;
  file_size_bytes: number;
}

function unwrap<T>(res: { data: APIResponse<T> }, fallbackMsg: string): T {
  if (res.data?.success && res.data.data !== undefined) {
    return res.data.data;
  }
  throw new Error(res.data?.message || res.data?.error || fallbackMsg);
}

export class ManualAdminService {
  static async list(): Promise<AdminManualItem[]> {
    const res = await apiClient.get<APIResponse<AdminManualItem[]>>('/admin/manuals');
    return unwrap(res, 'Failed to load manuals');
  }

  static async create(payload: AdminManualUpsertInput): Promise<AdminManualItem> {
    const res = await apiClient.post<APIResponse<AdminManualItem>>('/admin/manuals', payload);
    return unwrap(res, 'Failed to create manual');
  }

  static async update(id: number, payload: AdminManualUpsertInput): Promise<AdminManualItem> {
    const res = await apiClient.put<APIResponse<AdminManualItem>>(`/admin/manuals/${id}`, payload);
    return unwrap(res, 'Failed to update manual');
  }

  static async remove(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/manuals/${id}`);
    if (!res.data?.success) throw new Error(res.data?.message || 'Failed to delete manual');
  }

  static async uploadPdf(file: File): Promise<ManualPDFUploadResult> {
    const form = new FormData();
    form.append('file', file);
    const res = await apiClient.post<APIResponse<ManualPDFUploadResult>>('/admin/manuals/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return unwrap(res, 'Failed to upload PDF');
  }
}
