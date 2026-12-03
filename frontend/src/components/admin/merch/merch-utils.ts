'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CategoryService } from '@/services';
import type { Category } from '@/types';

export type CategoryNode = Category & { depth: number; total: number; kids: CategoryNode[]; path: string };

/** Admin category list as a tree with subtree product totals. */
export function useCategoryTree() {
  const query = useQuery({
    queryKey: ['admin', 'categories', 'flat'],
    queryFn: () => CategoryService.getAdminCategories(),
    staleTime: 60_000,
  });
  const data = useMemo(() => {
    const flat = query.data || [];
    const byId = new Map<number, CategoryNode>();
    flat.forEach((c) => byId.set(c.id, { ...c, depth: 0, total: Number(c.product_count) || 0, kids: [], path: c.name }));
    const roots: CategoryNode[] = [];
    byId.forEach((node) => {
      const parent = node.parent_id ? byId.get(node.parent_id) : undefined;
      if (parent) parent.kids.push(node);
      else roots.push(node);
    });
    const sortNodes = (list: CategoryNode[]) => list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
    const ordered: CategoryNode[] = [];
    const walk = (list: CategoryNode[], depth: number, prefix: string): number => {
      let sum = 0;
      sortNodes(list).forEach((n) => {
        n.depth = depth;
        n.path = prefix ? `${prefix} › ${n.name}` : n.name;
        ordered.push(n);
        n.total = (Number(n.product_count) || 0) + walk(n.kids, depth + 1, n.path);
        sum += n.total;
      });
      return sum;
    };
    walk(roots, 0, '');
    return { roots, ordered, byId };
  }, [query.data]);
  return { ...data, isLoading: query.isLoading };
}

/** ISO string -> value for <input type="datetime-local"> (local time). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value -> ISO string (or null when empty). */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

export function money(n: number | null | undefined): string {
  return `$${(Number(n) || 0).toFixed(2)}`;
}
