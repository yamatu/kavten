'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import {
  ArrowTopRightOnSquareIcon,
  ExclamationTriangleIcon,
  MegaphoneIcon,
  PencilSquareIcon,
  PlusIcon,
  SparklesIcon,
  TagIcon,
  TrashIcon,
  WindowIcon,
  HomeModernIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getErrorMessage } from '@/lib/errors';
import {
  MerchandisingService,
  emptyPromotion,
  type MerchSettings,
  type Promotion,
  type PromotionPreview,
  type PromotionScope,
} from '@/services/merchandising.service';
import SortableProductList from '@/components/admin/merch/SortableProductList';
import PromotionEditor from '@/components/admin/merch/PromotionEditor';
import { Card, ScheduleFields, Toggle, inputCls, labelCls } from '@/components/admin/merch/ui';
import { formatDateTime, fromLocalInput, money, toLocalInput, useCategoryTree } from '@/components/admin/merch/merch-utils';
import { STORE_CATEGORIES } from '@/lib/store-catalog';

type Tab = 'promotions' | 'home' | 'bar' | 'popup';

const STATUS_STYLE: Record<string, string> = {
  live: 'bg-emerald-100 text-emerald-800',
  scheduled: 'bg-blue-100 text-blue-800',
  ended: 'bg-gray-100 text-gray-600',
  disabled: 'bg-gray-100 text-gray-500',
};

export default function MarketingPage() {
  const { t, locale } = useAdminI18n();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('promotions');

  // ----- settings (home / bar / popup) -----
  const settingsQuery = useQuery({ queryKey: ['admin', 'merch', 'settings'], queryFn: () => MerchandisingService.getSettings() });
  const [settings, setSettings] = useState<MerchSettings | null>(null);
  const [savedJSON, setSavedJSON] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settingsQuery.data && !settings) {
      setSettings(settingsQuery.data.settings);
      setSavedJSON(JSON.stringify(settingsQuery.data.settings));
      setWarnings(settingsQuery.data.warnings || []);
    }
  }, [settingsQuery.data, settings]);

  const dirty = settings ? JSON.stringify(settings) !== savedJSON : false;

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await MerchandisingService.saveSettings(settings);
      setSettings(res.settings);
      setSavedJSON(JSON.stringify(res.settings));
      setWarnings(res.warnings || []);
      toast.success(t('merch.saved', { en: 'Saved. The storefront updates within a few minutes.', zh: '已保存，前台几分钟内生效。' }));
      queryClient.invalidateQueries({ queryKey: ['admin', 'merch'] });
    } catch (error) {
      toast.error(getErrorMessage(error, 'Save failed'));
    } finally {
      setSaving(false);
    }
  };

  const patch = <K extends keyof MerchSettings>(key: K, value: Partial<MerchSettings[K]>) =>
    setSettings((prev) => (prev ? { ...prev, [key]: { ...prev[key], ...value } } : prev));
  const patchHome = (value: Partial<MerchSettings['home']>) => setSettings((prev) => (prev ? { ...prev, home: { ...prev.home, ...value } } : prev));

  const tabs: Array<{ key: Tab; label: string; icon: typeof TagIcon }> = [
    { key: 'promotions', label: t('merch.tab.promotions', { en: 'Promotions & discounts', zh: '促销折扣' }), icon: TagIcon },
    { key: 'home', label: t('merch.tab.home', { en: 'Homepage products', zh: '首页商品' }), icon: HomeModernIcon },
    { key: 'bar', label: t('merch.tab.bar', { en: 'Announcement bar', zh: '顶部横幅' }), icon: MegaphoneIcon },
    { key: 'popup', label: t('merch.tab.popup', { en: 'Popup', zh: '弹窗' }), icon: WindowIcon },
  ];

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{t('merch.title', { en: 'Marketing Center', zh: '营销中心' })}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {t('merch.subtitle', {
                en: 'Discounts, homepage product picks, announcement bar and popup in one place.',
                zh: '在这里统一配置折扣活动、首页商品、顶部横幅和弹窗。',
              })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/catalog-board" className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <SparklesIcon className="h-4 w-4" /> {t('nav.catalogBoard', { en: 'Category board', zh: '分类商品看板' })}
            </Link>
            <Link href="/admin/coupons" className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <TagIcon className="h-4 w-4" /> {t('nav.coupons', 'Coupons')}
            </Link>
            <a href="/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <ArrowTopRightOnSquareIcon className="h-4 w-4" /> {t('merch.viewSite', { en: 'View storefront', zh: '查看前台' })}
            </a>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-gray-200">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === item.key ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </button>
          ))}
        </div>

        {tab !== 'promotions' && warnings.length > 0 ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {warnings.map((w) => (
              <p key={w} className="flex items-start gap-1.5"><ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" /> {w}</p>
            ))}
          </div>
        ) : null}

        {tab === 'promotions' ? <PromotionsTab /> : null}

        {tab !== 'promotions' && !settings ? <p className="py-10 text-center text-gray-500">{t('common.loading', 'Loading…')}</p> : null}

        {settings && tab === 'home' ? (
          <div className="space-y-5">
            <Card
              title={t('merch.hero.title', { en: 'Hero showcase (top of homepage)', zh: '首屏展示（Hero，最多 3 个）' })}
              desc={t('merch.hero.desc', { en: 'Leave empty to use the first fan favourites automatically.', zh: '留空时自动取"粉丝最爱"的前几个商品。' })}
            >
              <SortableProductList ids={settings.home.hero_product_ids} onChange={(ids) => patchHome({ hero_product_ids: ids })} max={3} />
            </Card>

            <Card
              title={t('merch.fan.title', { en: 'Fan favourites', zh: '粉丝最爱' })}
              desc={t('merch.fan.desc', {
                en: 'Drag to set the order. Products here get the ★ Pick badge. Hero products are not repeated in this grid.',
                zh: '拖动调整顺序；列表里的商品会带 ★ Pick 角标；已放在首屏的商品不会在这里重复出现。',
              })}
              right={<Toggle checked={settings.home.fan_favourites.enabled} onChange={(v) => patchHome({ fan_favourites: { ...settings.home.fan_favourites, enabled: v } })} label={t('merch.show', { en: 'Show on homepage', zh: '在首页显示' })} />}
            >
              <div className="mb-4 grid gap-3 md:grid-cols-[1fr_2fr_120px]">
                <div>
                  <label className={labelCls}>{t('merch.heading', { en: 'Heading', zh: '标题' })}</label>
                  <input className={inputCls} value={settings.home.fan_favourites.title} onChange={(e) => patchHome({ fan_favourites: { ...settings.home.fan_favourites, title: e.target.value } })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.subheading', { en: 'Sub-heading', zh: '副标题' })}</label>
                  <input className={inputCls} value={settings.home.fan_favourites.subtitle} onChange={(e) => patchHome({ fan_favourites: { ...settings.home.fan_favourites, subtitle: e.target.value } })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.showCount', { en: 'Show', zh: '显示数量' })}</label>
                  <select className={inputCls} value={settings.home.fan_favourites.limit} onChange={(e) => patchHome({ fan_favourites: { ...settings.home.fan_favourites, limit: Number(e.target.value) } })}>
                    {[4, 8, 12, 16, 20, 24].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              <SortableProductList ids={settings.home.fan_favourites.product_ids} onChange={(ids) => patchHome({ fan_favourites: { ...settings.home.fan_favourites, product_ids: ids } })} max={48} />
            </Card>

            <Card
              title={t('merch.sale.title', { en: 'Sale section', zh: '特价专区' })}
              desc={t('merch.sale.desc', {
                en: 'Automatic mode lists the biggest live discounts (promotions and compare-at prices). Also powers the /deals page.',
                zh: '自动模式会按折扣力度展示正在打折的商品（促销活动 + 手填原价），同时生成 /deals 特价页。',
              })}
              right={<Toggle checked={settings.home.sale.enabled} onChange={(v) => patchHome({ sale: { ...settings.home.sale, enabled: v } })} label={t('merch.show', { en: 'Show on homepage', zh: '在首页显示' })} />}
            >
              <div className="mb-4 grid gap-3 md:grid-cols-[1fr_2fr_150px_120px]">
                <div>
                  <label className={labelCls}>{t('merch.heading', { en: 'Heading', zh: '标题' })}</label>
                  <input className={inputCls} value={settings.home.sale.title} onChange={(e) => patchHome({ sale: { ...settings.home.sale, title: e.target.value } })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.subheading', { en: 'Sub-heading', zh: '副标题' })}</label>
                  <input className={inputCls} value={settings.home.sale.subtitle} onChange={(e) => patchHome({ sale: { ...settings.home.sale, subtitle: e.target.value } })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.mode', { en: 'Products', zh: '商品来源' })}</label>
                  <select className={inputCls} value={settings.home.sale.mode || 'auto'} onChange={(e) => patchHome({ sale: { ...settings.home.sale, mode: e.target.value as 'auto' | 'manual' } })}>
                    <option value="auto">{t('merch.mode.auto', { en: 'Automatic', zh: '自动' })}</option>
                    <option value="manual">{t('merch.mode.manual', { en: 'Hand-picked', zh: '手动挑选' })}</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>{t('merch.showCount', { en: 'Show', zh: '显示数量' })}</label>
                  <select className={inputCls} value={settings.home.sale.limit} onChange={(e) => patchHome({ sale: { ...settings.home.sale, limit: Number(e.target.value) } })}>
                    {[4, 8, 12, 16, 20, 24].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              {settings.home.sale.mode === 'manual' ? (
                <SortableProductList
                  ids={settings.home.sale.product_ids}
                  onChange={(ids) => patchHome({ sale: { ...settings.home.sale, product_ids: ids } })}
                  max={48}
                  hint={t('merch.sale.manualHint', { en: 'Only products that are actually discounted are shown on the storefront.', zh: '只有真正处于折扣中的商品才会在前台显示。' })}
                />
              ) : (
                <p className="rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-600">
                  {t('merch.sale.autoHint', { en: 'Create a promotion in the "Promotions & discounts" tab and its products appear here automatically.', zh: '在"促销折扣"里创建活动后，参与活动的商品会自动出现在这里。' })}
                </p>
              )}
            </Card>

            <Card
              title={t('merch.shelves.title', { en: 'Category shelves – pinned products', zh: '首页分类货架 · 置顶商品' })}
              desc={t('merch.shelves.desc', { en: 'Pinned products appear first in each category row on the homepage (up to 10).', zh: '置顶商品会排在首页对应分类货架的最前面（每个货架最多 10 个），其余按价格自动补齐。' })}
            >
              <ShelfPinsEditor pins={settings.home.shelf_pins} onChange={(pins) => patchHome({ shelf_pins: pins })} />
            </Card>
          </div>
        ) : null}

        {settings && tab === 'bar' ? (
          <Card
            title={t('merch.bar.title', { en: 'Announcement bar', zh: '顶部公告横幅' })}
            desc={t('merch.bar.desc', { en: 'A slim bar above the header on every page (hidden at checkout).', zh: '显示在每个页面顶部导航上方的细横幅（结账页不显示）。' })}
            right={<Toggle checked={settings.announcement.enabled} onChange={(v) => patch('announcement', { enabled: v })} label={t('merch.enabled', { en: 'Enabled', zh: '启用' })} />}
          >
            <div className="mb-5 overflow-hidden rounded-md border">
              <div className="px-10 py-2 text-center text-sm font-semibold" style={{ background: settings.announcement.background, color: settings.announcement.text_color }}>
                {settings.announcement.text || t('merch.bar.placeholder', { en: 'Your announcement text', zh: '横幅文字预览' })}
                {settings.announcement.countdown_to ? <span className="ml-2">· Ends in 2d 04:12:09</span> : null}
                {settings.announcement.coupon_code ? <span className="ml-2 rounded border border-dashed border-current px-1.5 font-mono text-xs">{settings.announcement.coupon_code}</span> : null}
                {settings.announcement.link_url ? <span className="ml-2 underline">{settings.announcement.link_text || 'Shop now'} →</span> : null}
              </div>
              <div className="bg-gray-50 px-3 py-1 text-center text-[11px] text-gray-400">{t('merch.preview', { en: 'Preview', zh: '预览' })}</div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className={labelCls}>{t('merch.bar.text', { en: 'Text', zh: '文字' })} *</label>
                <input className={inputCls} maxLength={200} value={settings.announcement.text} onChange={(e) => patch('announcement', { text: e.target.value })} placeholder="Spring Sale: up to 20% off V8 engines" />
              </div>
              <div>
                <label className={labelCls}>{t('merch.link', { en: 'Link (e.g. /deals)', zh: '链接（如 /deals）' })}</label>
                <input className={inputCls} value={settings.announcement.link_url} onChange={(e) => patch('announcement', { link_url: e.target.value })} placeholder="/deals" />
              </div>
              <div>
                <label className={labelCls}>{t('merch.linkText', { en: 'Link text', zh: '链接文字' })}</label>
                <input className={inputCls} value={settings.announcement.link_text} onChange={(e) => patch('announcement', { link_text: e.target.value })} placeholder="Shop deals" />
              </div>
              <div>
                <label className={labelCls}>{t('merch.coupon', { en: 'Coupon code (optional, click to copy)', zh: '优惠码（可选，点击可复制）' })}</label>
                <input className={`${inputCls} uppercase`} value={settings.announcement.coupon_code} onChange={(e) => patch('announcement', { coupon_code: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className={labelCls}>{t('merch.countdown', { en: 'Countdown to (optional)', zh: '倒计时截止（可选）' })}</label>
                <input type="datetime-local" className={inputCls} value={toLocalInput(settings.announcement.countdown_to)} onChange={(e) => patch('announcement', { countdown_to: fromLocalInput(e.target.value) })} />
              </div>
              <div className="flex items-end gap-4">
                <div>
                  <label className={labelCls}>{t('merch.bg', { en: 'Background', zh: '背景色' })}</label>
                  <input type="color" className="h-9 w-16 cursor-pointer rounded border" value={settings.announcement.background} onChange={(e) => patch('announcement', { background: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.fg', { en: 'Text colour', zh: '文字颜色' })}</label>
                  <input type="color" className="h-9 w-16 cursor-pointer rounded border" value={settings.announcement.text_color} onChange={(e) => patch('announcement', { text_color: e.target.value })} />
                </div>
                <div className="flex gap-1 pb-1">
                  {[['#1f1b18', '#ffffff'], ['#d7192a', '#ffffff'], ['#f6c945', '#1f1b18'], ['#0f766e', '#ffffff']].map(([bg, fg]) => (
                    <button key={bg} type="button" title={bg} onClick={() => patch('announcement', { background: bg, text_color: fg })} className="h-7 w-7 rounded-full border" style={{ background: bg }} />
                  ))}
                </div>
              </div>
              <div className="flex items-end">
                <Toggle checked={settings.announcement.dismissible} onChange={(v) => patch('announcement', { dismissible: v })} label={t('merch.dismissible', { en: 'Visitors can close it', zh: '访客可以关闭' })} />
              </div>
              <ScheduleFields t={t} starts={settings.announcement.starts_at} ends={settings.announcement.ends_at} onChange={(s, e) => patch('announcement', { starts_at: s, ends_at: e })} />
            </div>
          </Card>
        ) : null}

        {settings && tab === 'popup' ? (
          <Card
            title={t('merch.popup.title', { en: 'Promotional popup', zh: '促销弹窗' })}
            desc={t('merch.popup.desc', {
              en: 'Shown once per visitor per period, never on checkout / account pages. Editing the content shows it again to everyone.',
              zh: '每位访客在设定周期内只弹一次；结账、账户页面不会弹出。修改弹窗内容后会重新对所有人弹出。',
            })}
            right={<Toggle checked={settings.popup.enabled} onChange={(v) => patch('popup', { enabled: v })} label={t('merch.enabled', { en: 'Enabled', zh: '启用' })} />}
          >
            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className={labelCls}>{t('merch.popup.heading', { en: 'Title', zh: '标题' })} *</label>
                  <input className={inputCls} maxLength={120} value={settings.popup.title} onChange={(e) => patch('popup', { title: e.target.value })} placeholder="Get 10% off your first engine" />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls}>{t('merch.popup.body', { en: 'Text', zh: '正文' })}</label>
                  <textarea rows={3} className={inputCls} maxLength={600} value={settings.popup.body} onChange={(e) => patch('popup', { body: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls}>{t('merch.popup.image', { en: 'Image URL (optional, e.g. from Media Library)', zh: '图片地址（可选，可从媒体库复制）' })}</label>
                  <input className={inputCls} value={settings.popup.image_url} onChange={(e) => patch('popup', { image_url: e.target.value })} placeholder="/uploads/... or https://..." />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.coupon', { en: 'Coupon code (optional)', zh: '优惠码（可选）' })}</label>
                  <input className={`${inputCls} uppercase`} value={settings.popup.coupon_code} onChange={(e) => patch('popup', { coupon_code: e.target.value.toUpperCase() })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.popup.pages', { en: 'Show on', zh: '显示页面' })}</label>
                  <select className={inputCls} value={settings.popup.pages} onChange={(e) => patch('popup', { pages: e.target.value as 'all' | 'home' })}>
                    <option value="all">{t('merch.popup.pagesAll', { en: 'All storefront pages', zh: '所有前台页面' })}</option>
                    <option value="home">{t('merch.popup.pagesHome', { en: 'Homepage only', zh: '仅首页' })}</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>{t('merch.popup.button', { en: 'Button text', zh: '按钮文字' })}</label>
                  <input className={inputCls} value={settings.popup.button_text} onChange={(e) => patch('popup', { button_text: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.popup.buttonUrl', { en: 'Button link', zh: '按钮链接' })}</label>
                  <input className={inputCls} value={settings.popup.button_url} onChange={(e) => patch('popup', { button_url: e.target.value })} placeholder="/deals" />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.popup.delay', { en: 'Delay (seconds)', zh: '延迟弹出（秒）' })}</label>
                  <input type="number" min={0} max={120} className={inputCls} value={settings.popup.delay_seconds} onChange={(e) => patch('popup', { delay_seconds: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls}>{t('merch.popup.freq', { en: 'Show again after (days, 0 = every visit)', zh: '再次弹出间隔（天，0 = 每次访问）' })}</label>
                  <input type="number" min={0} max={365} className={inputCls} value={settings.popup.frequency_days} onChange={(e) => patch('popup', { frequency_days: Number(e.target.value) })} />
                </div>
                <ScheduleFields t={t} starts={settings.popup.starts_at} ends={settings.popup.ends_at} onChange={(s, e) => patch('popup', { starts_at: s, ends_at: e })} />
              </div>
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-400">{t('merch.preview', { en: 'Preview', zh: '预览' })}</p>
                <div className="overflow-hidden rounded-2xl border-2 border-gray-900 bg-white shadow-lg">
                  {settings.popup.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={settings.popup.image_url} alt="" className="h-40 w-full bg-gray-100 object-cover" />
                  ) : null}
                  <div className="p-5 text-center">
                    <p className="text-xl font-extrabold text-gray-900">{settings.popup.title || '—'}</p>
                    {settings.popup.body ? <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{settings.popup.body}</p> : null}
                    {settings.popup.coupon_code ? <p className="mx-auto mt-3 inline-block rounded border-2 border-dashed border-red-600 px-3 py-1 font-mono font-bold tracking-widest text-red-600">{settings.popup.coupon_code}</p> : null}
                    {settings.popup.button_url ? <p className="mt-4 rounded-full bg-red-600 py-2 text-sm font-bold text-white">{settings.popup.button_text || 'Shop now'}</p> : null}
                    <p className="mt-2 text-xs text-gray-400">No thanks</p>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        ) : null}

        {settings && tab !== 'promotions' ? (
          <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
            {dirty ? <span className="text-sm text-amber-700">{t('merch.unsaved', { en: 'Unsaved changes', zh: '有未保存的修改' })}</span> : null}
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={() => {
                setSettings(JSON.parse(savedJSON));
              }}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm disabled:opacity-40"
            >
              {t('merch.revert', { en: 'Revert', zh: '撤销修改' })}
            </button>
            <button type="button" disabled={!dirty || saving} onClick={saveSettings} className="rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {saving ? t('common.saving', 'Saving…') : t('common.save', 'Save')}
            </button>
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}

// ---------------------------------------------------------------------------
// Shelf pins
// ---------------------------------------------------------------------------

function ShelfPinsEditor({ pins, onChange }: { pins: Record<string, number[]>; onChange: (pins: Record<string, number[]>) => void }) {
  const { t } = useAdminI18n();
  const { byId } = useCategoryTree();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="divide-y rounded-lg border">
      {STORE_CATEGORIES.map((cat) => {
        const key = String(cat.id);
        const ids = pins[key] || [];
        const name = byId.get(cat.id)?.name || cat.slug;
        return (
          <div key={key} className="px-4 py-3">
            <button type="button" onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-center justify-between text-left">
              <span className="text-sm font-medium text-gray-900">{name}</span>
              <span className="text-xs text-gray-500">
                {ids.length > 0 ? t('merch.pinned', { en: `${ids.length} pinned`, zh: `已置顶 ${ids.length} 个` }) : t('merch.autoShelf', { en: 'automatic', zh: '自动' })} {open === key ? '▲' : '▼'}
              </span>
            </button>
            {open === key ? (
              <div className="mt-3">
                <SortableProductList ids={ids} max={10} onChange={(next) => onChange({ ...pins, [key]: next })} emptyText={t('merch.shelf.empty', { en: 'No pinned products – the shelf shows this category automatically.', zh: '没有置顶商品，货架会自动展示该分类的商品。' })} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------------

function scopeSummary(p: Promotion, t: ReturnType<typeof useAdminI18n>['t'], categoryName: (id: number) => string) {
  switch (p.scope) {
    case 'all':
      return t('merch.scope.allShort', { en: 'Whole store', zh: '全站商品' });
    case 'categories':
      return p.targets.category_ids.map(categoryName).join(', ');
    case 'brands':
      return p.targets.brands.join(', ');
    default:
      return t('merch.scope.productsShort', { en: `${p.targets.product_ids.length} products`, zh: `${p.targets.product_ids.length} 个指定商品` });
  }
}

function PromotionsTab() {
  const { t, locale } = useAdminI18n();
  const queryClient = useQueryClient();
  const { byId } = useCategoryTree();
  const { data: promotions, isLoading } = useQuery({ queryKey: ['admin', 'merch', 'promotions'], queryFn: () => MerchandisingService.listPromotions() });
  const [editing, setEditing] = useState<Promotion | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'merch'] });

  const toggleActive = async (p: Promotion) => {
    try {
      await MerchandisingService.updatePromotion(p.id, { ...p, is_active: !p.is_active });
      toast.success(p.is_active ? t('merch.promo.paused', { en: 'Promotion paused', zh: '活动已暂停' }) : t('merch.promo.resumed', { en: 'Promotion enabled', zh: '活动已启用' }));
      refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed'));
    }
  };

  const remove = async (p: Promotion) => {
    if (!window.confirm(t('merch.promo.confirmDelete', { en: `Delete "${p.name}"? Prices return to normal immediately.`, zh: `删除活动"${p.name}"？商品价格会立即恢复原价。` }))) return;
    try {
      await MerchandisingService.deletePromotion(p.id);
      toast.success(t('merch.deleted', { en: 'Deleted', zh: '已删除' }));
      refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed'));
    }
  };

  const discountText = (p: Promotion) => (p.discount_type === 'percent' ? `−${p.discount_value}%` : `−${money(p.discount_value)}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <p>
          {t('merch.promo.explain', {
            en: 'Promotions lower the price automatically for the products they target, show a −% badge and crossed-out price, and are charged at checkout. When several promotions match a product, the customer gets the lowest price.',
            zh: '促销活动会自动降低目标商品的售价：前台显示划线原价和 −% 角标，结账也按折后价收费。同一商品命中多个活动时，按对顾客最优惠的那个计算。',
          })}
        </p>
        <button type="button" onClick={() => setEditing(emptyPromotion())} className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">
          <PlusIcon className="h-4 w-4" /> {t('merch.promo.new', { en: 'New promotion', zh: '新建促销活动' })}
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">{t('merch.promo.name', { en: 'Promotion', zh: '活动' })}</th>
              <th className="px-4 py-3">{t('merch.promo.discount', { en: 'Discount', zh: '折扣' })}</th>
              <th className="px-4 py-3">{t('merch.promo.applies', { en: 'Applies to', zh: '适用范围' })}</th>
              <th className="px-4 py-3">{t('merch.promo.when', { en: 'Schedule', zh: '时间' })}</th>
              <th className="px-4 py-3">{t('merch.promo.status', { en: 'Status', zh: '状态' })}</th>
              <th className="px-4 py-3 text-right">{t('common.actions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">{t('common.loading', 'Loading…')}</td></tr>
            ) : (promotions || []).length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                  {t('merch.promo.none', { en: 'No promotions yet. Create one to put products on sale.', zh: '还没有促销活动。新建一个活动即可让商品打折。' })}
                </td>
              </tr>
            ) : (
              (promotions || []).map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{p.name}</div>
                    {p.label ? <div className="mt-0.5 inline-block rounded bg-gray-900 px-1.5 text-[11px] font-bold uppercase text-white">{p.label}</div> : null}
                  </td>
                  <td className="px-4 py-3 font-semibold text-red-600">{discountText(p)}</td>
                  <td className="max-w-xs px-4 py-3 text-gray-700">
                    <div className="line-clamp-2">{scopeSummary(p, t, (id) => byId.get(id)?.name || `#${id}`)}</div>
                    <div className="text-xs text-gray-400">
                      {t('merch.promo.count', { en: `${p.product_count ?? 0} products`, zh: `涉及 ${p.product_count ?? 0} 个商品` })}
                      {p.targets.exclude_product_ids.length ? ` · ${t('merch.promo.excluded', { en: `${p.targets.exclude_product_ids.length} excluded`, zh: `排除 ${p.targets.exclude_product_ids.length} 个` })}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    <div>{p.starts_at ? formatDateTime(p.starts_at, locale) : t('merch.promo.now', { en: 'Starts now', zh: '立即开始' })}</div>
                    <div>→ {p.ends_at ? formatDateTime(p.ends_at, locale) : t('merch.promo.noEnd', { en: 'No end date', zh: '不限结束时间' })}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status || 'disabled']}`}>
                      {{
                        live: t('merch.status.live', { en: 'Live', zh: '进行中' }),
                        scheduled: t('merch.status.scheduled', { en: 'Scheduled', zh: '未开始' }),
                        ended: t('merch.status.ended', { en: 'Ended', zh: '已结束' }),
                        disabled: t('merch.status.disabled', { en: 'Paused', zh: '已暂停' }),
                      }[p.status || 'disabled']}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" onClick={() => toggleActive(p)} className="mr-2 text-xs font-medium text-gray-600 hover:text-gray-900">
                      {p.is_active ? t('merch.pause', { en: 'Pause', zh: '暂停' }) : t('merch.enable', { en: 'Enable', zh: '启用' })}
                    </button>
                    <button type="button" onClick={() => setEditing(p)} className="mr-2 inline-flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:text-blue-800">
                      <PencilSquareIcon className="h-4 w-4" /> {t('common.edit', 'Edit')}
                    </button>
                    <button type="button" onClick={() => remove(p)} className="inline-flex items-center text-xs font-medium text-red-600 hover:text-red-800" aria-label="Delete">
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing ? (
        <PromotionEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
