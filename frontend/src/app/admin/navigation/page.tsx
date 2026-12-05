'use client';

import AdminLayout from '@/components/admin/AdminLayout';
import { useAdminI18n } from '@/lib/admin-i18n';
import {
  SiteNavService,
  type SiteNavConfig,
  type SiteNavItem,
} from '@/services';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

const ICON_OPTIONS = [
  { value: 'community', labelZh: '社区论坛 (Community)', labelEn: 'Community' },
  { value: 'guides', labelZh: '指南攻略 (Guides)', labelEn: 'Guides' },
  { value: 'track', labelZh: '物流查单 (Track Order)', labelEn: 'Track Order' },
  { value: 'contact', labelZh: '联系我们 (Contact)', labelEn: 'Contact' },
  { value: 'about', labelZh: '关于我们 (About)', labelEn: 'About' },
  { value: 'link', labelZh: '通用链接 (Link)', labelEn: 'General Link' },
];

const PLACEMENT_OPTIONS = [
  { value: 'category_hub', labelZh: '整合在大类栏下拉入口中', labelEn: 'Category Bar Hub Dropdown' },
  { value: 'category_pin', labelZh: '直接固定在大类栏右侧', labelEn: 'Pinned on Category Bar' },
  { value: 'hidden', labelZh: '隐藏', labelEn: 'Hidden' },
];

export default function AdminNavigationPage() {
  const { locale } = useAdminI18n();
  const isZh = locale === 'zh';
  const qc = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'site-nav'],
    queryFn: () => SiteNavService.getAdmin(),
  });

  const [form, setForm] = useState<SiteNavConfig>({
    hub_label: 'Community & Help',
    hub_subtitle: 'Community forum, build guides, parcel tracking & direct support',
    items: [],
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      hub_label: data.hub_label || 'Community & Help',
      hub_subtitle: data.hub_subtitle || '',
      items: Array.isArray(data.items) ? data.items : [],
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleaned: SiteNavConfig = {
        hub_label: form.hub_label.trim() || 'Community & Help',
        hub_subtitle: form.hub_subtitle.trim(),
        items: form.items.map((item, idx) => ({
          ...item,
          key: item.key.trim() || `nav_${idx + 1}`,
          label: item.label.trim(),
          description: item.description.trim(),
          href: item.href.trim(),
          badge: item.badge.trim(),
          sort_order: Number.isFinite(Number(item.sort_order)) ? Number(item.sort_order) : (idx + 1) * 10,
        })),
      };
      return SiteNavService.updateAdmin(cleaned);
    },
    onSuccess: async (saved) => {
      setForm(saved);
      toast.success(isZh ? '导航栏目配置已保存并刷新缓存' : 'Navigation settings saved');
      await qc.invalidateQueries({ queryKey: ['admin', 'site-nav'] });
      await qc.invalidateQueries({ queryKey: ['public', 'site-nav'] });
    },
    onError: (e: any) => toast.error(e?.message || (isZh ? '保存失败' : 'Failed to save')),
  });

  const updateItem = (idx: number, patch: Partial<SiteNavItem>) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const addItem = () => {
    const nextOrder = form.items.length > 0 ? Math.max(...form.items.map((i) => i.sort_order || 0)) + 10 : 10;
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          key: `custom_${Date.now()}`,
          label: isZh ? '新入口' : 'New Link',
          description: '',
          href: '/contact',
          icon: 'link',
          placement: 'category_hub',
          badge: '',
          enabled: true,
          sort_order: nextOrder,
        },
      ],
    }));
  };

  const removeItem = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {isZh ? '大类栏导航与服务入口管理' : 'Header Category Bar Navigation'}
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              {isZh
                ? '管理整合到商品大类栏中的社区、指南、查快递、联系我们、关于我们等核心功能入口。修改保存后前台实时同步。'
                : 'Manage Community, Guides, Track Order, Contact, and About links integrated into the storefront category bar.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center rounded-md border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {isZh ? '刷新' : 'Refresh'}
            </button>
            <button
              type="button"
              disabled={saveMutation.isPending || isLoading}
              onClick={() => saveMutation.mutate()}
              className="inline-flex items-center rounded-md bg-yellow-500 px-4 py-2 text-sm font-semibold text-black hover:bg-yellow-600 disabled:opacity-60"
            >
              {saveMutation.isPending ? (isZh ? '保存中...' : 'Saving...') : (isZh ? '保存配置' : 'Save Navigation')}
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="bg-white rounded-lg shadow p-6 text-sm text-gray-600">
            {isZh ? '加载中...' : 'Loading...'}
          </div>
        ) : isError ? (
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-red-600">{String((error as any)?.message || 'Failed to load')}</p>
          </div>
        ) : (
          <>
            {/* Hub Tab Settings */}
            <div className="bg-white rounded-lg shadow p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  {isZh ? '大类栏右侧整合入口设置' : 'Category Bar Hub Tab'}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {isZh
                    ? '设置大类栏右侧下拉主入口的名称和副标题，用于承接所有设置为「整合在大类栏下拉入口中」的页面。'
                    : 'Configure the title and subtitle of the right-side hub menu inside the category bar.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {isZh ? '入口名称' : 'Hub Tab Label'}
                  </label>
                  <input
                    value={form.hub_label}
                    onChange={(e) => setForm((p) => ({ ...p, hub_label: e.target.value }))}
                    className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                    placeholder="Community & Help"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {isZh ? '下拉面板说明文案' : 'Dropdown Subtitle'}
                  </label>
                  <input
                    value={form.hub_subtitle}
                    onChange={(e) => setForm((p) => ({ ...p, hub_subtitle: e.target.value }))}
                    className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                    placeholder="Community forum, build guides, parcel tracking & direct support"
                  />
                </div>
              </div>
            </div>

            {/* Links List */}
            <div className="bg-white rounded-lg shadow p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    {isZh ? '功能入口列表' : 'Navigation Links'}
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isZh
                      ? '支持调整顺序、开关显示、切换展示位置（下拉整合或直接固定在大类栏）及自定义路径。'
                      : 'Reorder, toggle, or change placement between the category-bar dropdown and pinned tabs.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  + {isZh ? '新增入口' : 'Add Link'}
                </button>
              </div>

              <div className="space-y-4">
                {form.items.map((item, idx) => (
                  <div key={`${item.key}-${idx}`} className="rounded-lg border border-gray-200 bg-gray-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            onChange={(e) => updateItem(idx, { enabled: e.target.checked })}
                            className="h-4 w-4 rounded border-gray-300 text-yellow-600 focus:ring-yellow-500"
                          />
                          <span>{isZh ? '启用' : 'Enabled'}</span>
                        </label>
                        <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-500">
                          {item.key}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="text-xs font-medium text-red-600 hover:text-red-700"
                      >
                        {isZh ? '删除' : 'Remove'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '标题' : 'Label'}
                        </label>
                        <input
                          value={item.label}
                          onChange={(e) => updateItem(idx, { label: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '跳转路径 (URL)' : 'Path / URL'}
                        </label>
                        <input
                          value={item.href}
                          onChange={(e) => updateItem(idx, { href: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                          placeholder="/track-order"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '图标' : 'Icon'}
                        </label>
                        <select
                          value={item.icon}
                          onChange={(e) => updateItem(idx, { icon: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          {ICON_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {isZh ? opt.labelZh : opt.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '排序（小靠前）' : 'Sort Order'}
                        </label>
                        <input
                          type="number"
                          value={item.sort_order}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            updateItem(idx, { sort_order: Number.isNaN(n) ? 0 : n });
                          }}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '下拉卡片简介文案' : 'Card Description'}
                        </label>
                        <input
                          value={item.description}
                          onChange={(e) => updateItem(idx, { description: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '展示位置' : 'Placement'}
                        </label>
                        <select
                          value={item.placement}
                          onChange={(e) => updateItem(idx, { placement: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          {PLACEMENT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {isZh ? opt.labelZh : opt.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {isZh ? '角标（可选）' : 'Badge (Optional)'}
                        </label>
                        <input
                          value={item.badge}
                          onChange={(e) => updateItem(idx, { badge: e.target.value })}
                          className="block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                          placeholder="Forum / Tracking"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
