'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  CubeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  NoSymbolIcon,
  PencilSquareIcon,
  PlayCircleIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import { PostTypePill } from '@/components/forum/ForumUI';
import { useAdminI18n } from '@/lib/admin-i18n';
import { getProductImageUrl } from '@/lib/utils';
import {
  ForumAdminService,
  ForumService,
  forumProductHubPath,
  forumTopicPath,
  type ForumCategory,
  type ForumPost,
  type ForumPostType,
  type ForumProductRef,
  type ForumReply,
  type ForumReport,
  type ForumSettings,
  type ForumStats,
  type ForumStatus,
  type ForumVideo,
} from '@/services/forum.service';

type Tab = 'queue' | 'topics' | 'replies' | 'reports' | 'categories' | 'settings';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-700',
  hidden: 'bg-gray-200 text-gray-700',
};

function fmt(iso?: string | null) {
  return iso ? new Date(iso).toLocaleString() : '';
}

export default function AdminForumPage() {
  const { locale } = useAdminI18n();
  const zh = locale === 'zh';
  const L = useCallback((cn: string, en: string) => (zh ? cn : en), [zh]);
  const statusLabel = (s: string) =>
    ({ pending: L('待审核', 'Pending'), approved: L('已发布', 'Approved'), rejected: L('已拒绝', 'Rejected'), hidden: L('已隐藏', 'Hidden') })[s] || s;

  const [tab, setTab] = useState<Tab>('queue');
  const [stats, setStats] = useState<ForumStats | null>(null);
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [postTotal, setPostTotal] = useState(0);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [reports, setReports] = useState<ForumReport[]>([]);
  const [settings, setSettings] = useState<ForumSettings | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStats = useCallback(() => {
    ForumAdminService.stats().then(setStats).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setSelected([]);
    try {
      if (tab === 'queue') {
        const [p, r] = await Promise.all([
          ForumAdminService.posts({ status: 'pending', page_size: 50 }),
          ForumAdminService.replies({ status: 'pending', page_size: 50 }),
        ]);
        setPosts(p.posts);
        setPostTotal(p.total);
        setReplies(r.replies);
      } else if (tab === 'topics') {
        const p = await ForumAdminService.posts({ status: statusFilter, q: query || undefined, page, page_size: 20 });
        setPosts(p.posts);
        setPostTotal(p.total);
      } else if (tab === 'replies') {
        const r = await ForumAdminService.replies({ status: statusFilter, q: query || undefined, page, page_size: 30 });
        setReplies(r.replies);
      } else if (tab === 'reports') {
        setReports(await ForumAdminService.reports('open'));
      } else if (tab === 'categories') {
        setCategories(await ForumAdminService.categories());
      } else if (tab === 'settings') {
        setSettings(await ForumAdminService.settings());
      }
    } catch {
      // toast handled globally
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter, query, page]);

  useEffect(() => {
    void load();
    loadStats();
  }, [load, loadStats]);

  useEffect(() => {
    ForumAdminService.categories().then(setCategories).catch(() => undefined);
  }, []);

  const refreshAll = () => {
    void load();
    loadStats();
  };

  const setPostStatus = async (ids: number[], status: ForumStatus) => {
    let reason = '';
    if (status === 'rejected') {
      const r = window.prompt(L('拒绝原因（会显示给作者，可留空）', 'Reason shown to the author (optional)'));
      if (r === null) return;
      reason = r;
    }
    await ForumAdminService.bulkPosts(ids, status, reason);
    toast.success(L('已更新', 'Updated'));
    refreshAll();
  };

  const setReplyStatus = async (ids: number[], status: ForumStatus) => {
    await ForumAdminService.bulkReplies(ids, status);
    toast.success(L('已更新', 'Updated'));
    refreshAll();
  };

  const tabs: Array<[Tab, string, number?]> = [
    ['queue', L('审核队列', 'Review queue'), (stats?.pending_posts || 0) + (stats?.pending_replies || 0)],
    ['topics', L('全部帖子', 'All topics')],
    ['replies', L('全部回复', 'Replies')],
    ['reports', L('举报', 'Reports'), stats?.open_reports],
    ['categories', L('分类', 'Categories')],
    ['settings', L('设置', 'Settings')],
  ];

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{L('论坛管理', 'Community Forum')}</h1>
            <p className="text-sm text-gray-500">{L('审核、编辑会员帖子与回复，管理分类和审核规则。', 'Moderate and edit member topics and replies, manage categories and rules.')}</p>
          </div>
          <div className="flex gap-2">
            <a href="/forum" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <ArrowTopRightOnSquareIcon className="h-4 w-4" />{L('查看论坛', 'View forum')}
            </a>
            <button type="button" onClick={() => setEditing('new')} className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
              <PlusIcon className="h-4 w-4" />{L('发布官方帖子', 'New official topic')}
            </button>
          </div>
        </div>

        {stats ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              [L('待审帖子', 'Pending topics'), stats.pending_posts, 'text-yellow-700'],
              [L('待审回复', 'Pending replies'), stats.pending_replies, 'text-yellow-700'],
              [L('未处理举报', 'Open reports'), stats.open_reports, 'text-red-600'],
              [L('帖子总数', 'Topics'), stats.total_posts, 'text-gray-900'],
              [L('回复总数', 'Replies'), stats.total_replies, 'text-gray-900'],
            ].map(([label, n, cls]) => (
              <div key={String(label)} className="rounded-lg bg-white p-4 shadow-sm">
                <p className="text-xs text-gray-500">{label}</p>
                <p className={`mt-1 text-2xl font-bold ${cls}`}>{n}</p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1 border-b border-gray-200">
          {tabs.map(([key, label, badge]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setTab(key); setPage(1); setStatusFilter('all'); setQuery(''); }}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === key ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
            >
              {label}
              {badge ? <span className="ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span> : null}
            </button>
          ))}
        </div>

        {(tab === 'topics' || tab === 'replies') && (
          <div className="flex flex-wrap items-center gap-2">
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-md border-gray-300 text-sm">
              <option value="all">{L('全部状态', 'All statuses')}</option>
              {(['pending', 'approved', 'rejected', 'hidden'] as const).map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
            <form onSubmit={(e) => { e.preventDefault(); setPage(1); void load(); }} className="flex gap-2">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('搜索标题/内容', 'Search title/content')} className="rounded-md border-gray-300 text-sm" />
              <button type="submit" className="rounded-md bg-gray-800 px-3 py-1.5 text-sm text-white">{L('搜索', 'Search')}</button>
            </form>
          </div>
        )}

        {loading ? <p className="text-sm text-gray-500">{L('加载中…', 'Loading…')}</p> : null}

        {(tab === 'queue' || tab === 'topics') && (
          <section className="rounded-lg bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="font-semibold text-gray-900">{tab === 'queue' ? L('待审核帖子', 'Topics awaiting review') : L('帖子', 'Topics')} <span className="text-gray-400">({postTotal})</span></h2>
              {selected.length > 0 && (
                <div className="flex gap-2 text-sm">
                  <span className="self-center text-gray-500">{L(`已选 ${selected.length} 条`, `${selected.length} selected`)}</span>
                  <button type="button" onClick={() => void setPostStatus(selected, 'approved')} className="rounded bg-green-600 px-2.5 py-1 text-white">{L('批量通过', 'Approve')}</button>
                  <button type="button" onClick={() => void setPostStatus(selected, 'rejected')} className="rounded bg-red-600 px-2.5 py-1 text-white">{L('批量拒绝', 'Reject')}</button>
                  <button type="button" onClick={() => void setPostStatus(selected, 'hidden')} className="rounded bg-gray-600 px-2.5 py-1 text-white">{L('批量隐藏', 'Hide')}</button>
                </div>
              )}
            </div>
            {posts.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">{tab === 'queue' ? L('没有待审核的帖子', 'Nothing to review') : L('没有帖子', 'No topics')}</p>
            ) : (
              <ul className="divide-y">
                {posts.map((p) => (
                  <li key={p.id} className="flex gap-3 p-4">
                    <input
                      type="checkbox"
                      checked={selected.includes(p.id)}
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                      className="mt-1"
                    />
                    <img src={p.author.avatar_url} alt="" className="h-9 w-9 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_STYLE[p.status]}`}>{statusLabel(p.status)}</span>
                        <PostTypePill type={p.post_type} />
                        {p.is_pinned ? <MapPinIcon className="h-4 w-4 text-blue-600" /> : null}
                        {p.is_locked ? <LockClosedIcon className="h-4 w-4 text-gray-500" /> : null}
                        <button type="button" onClick={() => setEditing(p.id)} className="text-left font-semibold text-gray-900 hover:text-blue-700">{p.title}</button>
                        {p.product ? (
                          <a
                            href={forumProductHubPath(p.product)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100"
                          >
                            <CubeIcon className="h-3 w-3 shrink-0" />
                            <span className="max-w-[220px] truncate">{p.product.name}</span>
                          </a>
                        ) : null}
                        {p.engine_spec ? <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">{p.engine_spec}</span> : null}
                        {p.open_reports ? <span className="rounded bg-red-100 px-1.5 text-xs text-red-700">{L(`${p.open_reports} 条举报`, `${p.open_reports} reports`)}</span> : null}
                        {p.pending_replies ? <span className="rounded bg-yellow-100 px-1.5 text-xs text-yellow-800">{L(`${p.pending_replies} 条回复待审`, `${p.pending_replies} replies pending`)}</span> : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-gray-600">{p.content}</p>
                      {((p.image_list && p.image_list.length > 0) || (p.video_list && p.video_list.length > 0)) ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(p.image_list || []).slice(0, 4).map((src) => (
                            <img key={src} src={src} alt="" className="h-11 w-14 rounded border object-cover" />
                          ))}
                          {(p.video_list || []).slice(0, 2).map((v) => (
                            <span key={`${v.provider}:${v.video_id}`} className="relative inline-block h-11 w-16 overflow-hidden rounded border bg-slate-900">
                              {v.thumbnail_url ? <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover opacity-80" /> : null}
                              <PlayCircleIcon className="absolute inset-0 m-auto h-5 w-5 text-white" />
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {p.review_note ? (
                        <p className="mt-1 text-xs text-indigo-700">{L('审核备注：', 'Review note: ')}{p.review_note}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-gray-400">
                        {p.author.display_name}{p.author.email ? ` · ${p.author.email}` : ''}{p.author.forum_banned ? ` · ${L('已禁言', 'banned')}` : ''} · {p.category?.name} · {fmt(p.created_at)}{p.reviewed_at ? ` · ${L('审于', 'Reviewed')} ${fmt(p.reviewed_at)}` : ''} · {L('赞', 'Likes')} {p.like_count} · {L('回复', 'Replies')} {p.reply_count}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1 text-xs">
                      {p.status !== 'approved' && <button type="button" onClick={() => void setPostStatus([p.id], 'approved')} className="inline-flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-white"><CheckIcon className="h-3.5 w-3.5" />{L('通过', 'Approve')}</button>}
                      {p.status === 'pending' && <button type="button" onClick={() => void setPostStatus([p.id], 'rejected')} className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-white"><XMarkIcon className="h-3.5 w-3.5" />{L('拒绝', 'Reject')}</button>}
                      {p.status === 'approved' && <button type="button" onClick={() => void setPostStatus([p.id], 'hidden')} className="inline-flex items-center gap-1 rounded bg-gray-600 px-2 py-1 text-white"><EyeSlashIcon className="h-3.5 w-3.5" />{L('隐藏', 'Hide')}</button>}
                      <button type="button" onClick={() => setEditing(p.id)} className="inline-flex items-center gap-1 rounded border px-2 py-1"><PencilSquareIcon className="h-3.5 w-3.5" />{L('编辑', 'Edit')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {tab === 'topics' && postTotal > 20 && (
              <div className="flex justify-center gap-2 border-t p-3 text-sm">
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">{L('上一页', 'Prev')}</button>
                <span className="self-center">{page} / {Math.ceil(postTotal / 20)}</span>
                <button type="button" disabled={page >= Math.ceil(postTotal / 20)} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">{L('下一页', 'Next')}</button>
              </div>
            )}
          </section>
        )}

        {(tab === 'queue' || tab === 'replies') && (
          <section className="rounded-lg bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="font-semibold text-gray-900">{tab === 'queue' ? L('待审核回复', 'Replies awaiting review') : L('回复', 'Replies')}</h2>
              {selected.length > 0 && tab === 'replies' && (
                <div className="flex gap-2 text-sm">
                  <button type="button" onClick={() => void setReplyStatus(selected, 'approved')} className="rounded bg-green-600 px-2.5 py-1 text-white">{L('批量通过', 'Approve')}</button>
                  <button type="button" onClick={() => void setReplyStatus(selected, 'hidden')} className="rounded bg-gray-600 px-2.5 py-1 text-white">{L('批量隐藏', 'Hide')}</button>
                </div>
              )}
            </div>
            {replies.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">{L('没有回复', 'No replies')}</p>
            ) : (
              <ul className="divide-y">
                {replies.map((r) => (
                  <li key={r.id} className="flex gap-3 p-4">
                    {tab === 'replies' && (
                      <input type="checkbox" checked={selected.includes(r.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)))} className="mt-1" />
                    )}
                    <img src={r.author.avatar_url} alt="" className="h-8 w-8 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS_STYLE[r.status]}`}>{statusLabel(r.status)}</span>
                        <button type="button" onClick={() => setEditing(r.post_id)} className="font-medium text-blue-700 hover:underline">{L('所属帖子：', 'In: ')}{r.post_title}</button>
                        {r.open_reports ? <span className="rounded bg-red-100 px-1.5 text-red-700">{L(`${r.open_reports} 条举报`, `${r.open_reports} reports`)}</span> : null}
                      </div>
                      <p className="mt-1 whitespace-pre-line text-sm text-gray-800">{r.content}</p>
                      {r.image_list.length > 0 && <div className="mt-1 flex gap-1">{r.image_list.map((src) => <img key={src} src={src} alt="" className="h-12 w-12 rounded object-cover" />)}</div>}
                      <p className="mt-1 text-xs text-gray-400">{r.author.display_name}{r.author.email ? ` · ${r.author.email}` : ''} · {fmt(r.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1 text-xs">
                      {r.status !== 'approved' && <button type="button" onClick={() => void setReplyStatus([r.id], 'approved')} className="rounded bg-green-600 px-2 py-1 text-white">{L('通过', 'Approve')}</button>}
                      {r.status !== 'hidden' && <button type="button" onClick={() => void setReplyStatus([r.id], 'hidden')} className="rounded bg-gray-600 px-2 py-1 text-white">{L('隐藏', 'Hide')}</button>}
                      <button type="button" onClick={async () => { if (window.confirm(L('确定删除这条回复？', 'Delete this reply?'))) { await ForumAdminService.deleteReply(r.id); refreshAll(); } }} className="rounded border border-red-300 px-2 py-1 text-red-600">{L('删除', 'Delete')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'reports' && (
          <section className="rounded-lg bg-white shadow-sm">
            {reports.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">{L('没有未处理的举报', 'No open reports')}</p>
            ) : (
              <ul className="divide-y">
                {reports.map((r) => (
                  <li key={r.id} className="flex items-start gap-3 p-4">
                    <div className="min-w-0 flex-1 text-sm">
                      <p><span className="rounded bg-gray-100 px-1.5 text-xs">{r.target_type === 'post' ? L('帖子', 'Topic') : L('回复', 'Reply')}</span> <span className="font-medium">{r.snippet}</span></p>
                      <p className="mt-1 text-gray-600">{L('原因：', 'Reason: ')}{r.reason || L('（未填写）', '(none)')}</p>
                      <p className="mt-1 text-xs text-gray-400">{L('举报人：', 'By ')}{r.reporter} · {fmt(r.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 gap-2 text-xs">
                      <button type="button" onClick={() => setEditing(r.post_id)} className="rounded border px-2 py-1">{L('查看处理', 'Review')}</button>
                      <button type="button" onClick={async () => { await ForumAdminService.resolveReport(r.id); refreshAll(); }} className="rounded bg-gray-700 px-2 py-1 text-white">{L('忽略', 'Dismiss')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'categories' && <CategoriesPanel L={L} categories={categories} onChanged={refreshAll} />}
        {tab === 'settings' && settings && <SettingsPanel L={L} settings={settings} onSaved={setSettings} />}
      </div>

      {editing !== null && (
        <TopicEditor
          L={L}
          statusLabel={statusLabel}
          id={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onChanged={refreshAll}
        />
      )}
    </AdminLayout>
  );
}

type LFn = (cn: string, en: string) => string;

function CategoriesPanel({ L, categories, onChanged }: { L: LFn; categories: ForumCategory[]; onChanged: () => void }) {
  const [draft, setDraft] = useState<Partial<ForumCategory> | null>(null);
  const save = async () => {
    if (!draft?.name?.trim()) return toast.error(L('请填写名称', 'Name is required'));
    await ForumAdminService.saveCategory(draft);
    toast.success(L('已保存', 'Saved'));
    setDraft(null);
    onChanged();
  };
  return (
    <section className="rounded-lg bg-white shadow-sm">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">{L('论坛分类', 'Categories')}</h2>
        <button type="button" onClick={() => setDraft({ name: '', slug: '', description: '', sort_order: (categories.length + 1) * 10, is_active: true })} className="rounded bg-blue-600 px-3 py-1.5 text-sm text-white">{L('新增分类', 'Add category')}</button>
      </div>
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs text-gray-500">
          <tr><th className="px-4 py-2">{L('名称', 'Name')}</th><th className="px-4 py-2">Slug</th><th className="px-4 py-2">{L('帖子', 'Topics')}</th><th className="px-4 py-2">{L('排序', 'Order')}</th><th className="px-4 py-2">{L('状态', 'Status')}</th><th /></tr>
        </thead>
        <tbody className="divide-y">
          {categories.map((c) => (
            <tr key={c.id}>
              <td className="px-4 py-2"><p className="font-medium">{c.name}</p><p className="text-xs text-gray-500">{c.description}</p></td>
              <td className="px-4 py-2 text-gray-500">{c.slug}</td>
              <td className="px-4 py-2">{c.post_count}</td>
              <td className="px-4 py-2">{c.sort_order}</td>
              <td className="px-4 py-2">{c.is_active ? L('启用', 'Active') : L('停用', 'Disabled')}</td>
              <td className="px-4 py-2 text-right">
                <button type="button" onClick={() => setDraft(c)} className="text-blue-600">{L('编辑', 'Edit')}</button>
                <button type="button" onClick={async () => { if (window.confirm(L('删除分类？', 'Delete category?'))) { await ForumAdminService.deleteCategory(c.id); onChanged(); } }} className="ml-3 text-red-600">{L('删除', 'Delete')}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {draft && (
        <div className="space-y-3 border-t bg-gray-50 p-4">
          <div className="grid gap-3 md:grid-cols-3">
            <input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={L('名称（英文，前台显示）', 'Name')} className="rounded-md border-gray-300 text-sm" />
            <input value={draft.slug || ''} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} placeholder={L('Slug（留空自动生成）', 'Slug (auto)')} className="rounded-md border-gray-300 text-sm" />
            <input type="number" value={draft.sort_order || 0} onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) })} className="rounded-md border-gray-300 text-sm" />
          </div>
          <input value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder={L('简介（英文）', 'Description')} className="w-full rounded-md border-gray-300 text-sm" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_active !== false} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />{L('启用', 'Active')}</label>
          <div className="flex gap-2"><button type="button" onClick={() => void save()} className="rounded bg-blue-600 px-3 py-1.5 text-sm text-white">{L('保存', 'Save')}</button><button type="button" onClick={() => setDraft(null)} className="text-sm text-gray-600">{L('取消', 'Cancel')}</button></div>
        </div>
      )}
    </section>
  );
}

function SettingsPanel({ L, settings, onSaved }: { L: LFn; settings: ForumSettings; onSaved: (s: ForumSettings) => void }) {
  const [s, setS] = useState(settings);
  const [bumpVersion, setBumpVersion] = useState(false);
  const save = async () => {
    const saved = await ForumAdminService.saveSettings({ ...s, bump_guidelines_version: bumpVersion });
    setS(saved);
    setBumpVersion(false);
    onSaved(saved);
    toast.success(L('设置已保存', 'Settings saved'));
  };
  return (
    <section className="space-y-5 rounded-lg bg-white p-5 shadow-sm">
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-gray-900">{L('审核与发帖开关', 'Moderation & Posting Controls')}</h3>
        {[
          ['enabled', L('开放论坛发帖（关闭后只读）', 'Allow posting (off = read-only)')],
          ['posts_need_approval', L('新帖子需要审核后才公开（推荐开启）', 'New topics require approval (recommended)')],
          ['replies_need_approval', L('回复需要审核后才公开', 'Replies require approval')],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={Boolean(s[key as keyof ForumSettings])} onChange={(e) => setS({ ...s, [key]: e.target.checked })} />
            {label}
          </label>
        ))}
        <div>
          <label className="block text-sm font-medium">{L('敏感词（逗号或换行分隔，命中后自动进入审核）', 'Blocked words (comma or newline separated; matches go to review)')}</label>
          <textarea rows={3} value={s.blocked_words} onChange={(e) => setS({ ...s, blocked_words: e.target.value })} className="mt-1 w-full rounded-md border-gray-300 text-sm" />
          <p className="mt-1 text-xs text-gray-500">{L('另外：含 4 个以上链接的帖子/回复也会自动进入审核。', 'Content with more than 3 links is also held for review automatically.')}</p>
        </div>
      </div>

      <div className="space-y-3 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900">{L('首次进入社区守则弹窗（Community Guidelines）', 'First-Visit Community Guidelines Modal')}</h3>
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">
            {L(`当前版本 v${s.guidelines_version || 1}`, `Current version v${s.guidelines_version || 1}`)}
          </span>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={s.require_guidelines_ack !== false}
            onChange={(e) => setS({ ...s, require_guidelines_ack: e.target.checked })}
          />
          {L('访客首次进入论坛时弹出社区守则', 'Show community guidelines popup on first visit')}
        </label>
        <div>
          <label className="block text-sm font-medium">{L('弹窗标题（英文，前台展示）', 'Modal title')}</label>
          <input
            value={s.guidelines_title || ''}
            onChange={(e) => setS({ ...s, guidelines_title: e.target.value })}
            placeholder="Kavten Model Engine Forum Guidelines"
            className="mt-1 w-full rounded-md border-gray-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">{L('导语说明（英文，前台展示）', 'Intro paragraph')}</label>
          <textarea
            rows={2}
            value={s.guidelines_intro || ''}
            onChange={(e) => setS({ ...s, guidelines_intro: e.target.value })}
            className="mt-1 w-full rounded-md border-gray-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">{L('守则条目（每行一条，前台自动编号展示）', 'Rules (one rule per line; auto-numbered on storefront)')}</label>
          <textarea
            rows={6}
            value={s.guidelines_rules || ''}
            onChange={(e) => setS({ ...s, guidelines_rules: e.target.value })}
            className="mt-1 w-full rounded-md border-gray-300 font-mono text-xs leading-6"
          />
        </div>
        <label className="flex items-center gap-3 rounded-md bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
          <input type="checkbox" checked={bumpVersion} onChange={(e) => setBumpVersion(e.target.checked)} />
          {L('保存时升级版本号（让之前已确认过的会员再次看到新守则）', 'Bump guidelines version on save (re-show updated rules to returning members)')}
        </label>
      </div>

      <button type="button" onClick={() => void save()} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">{L('保存设置', 'Save settings')}</button>
    </section>
  );
}

function TopicEditor({
  L, statusLabel, id, categories, onClose, onChanged,
}: {
  L: LFn;
  statusLabel: (s: string) => string;
  id: number | 'new';
  categories: ForumCategory[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const isNew = id === 'new';
  const [post, setPost] = useState<ForumPost | null>(null);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [form, setForm] = useState({
    title: '',
    content: '',
    category_id: categories[0]?.id || 0,
    post_type: 'discussion' as ForumPostType,
    engine_spec: '',
    status: 'approved' as ForumStatus,
    is_pinned: false,
    is_locked: false,
    reject_reason: '',
    review_note: '',
    images: [] as string[],
    videos: [] as ForumVideo[],
    product_id: '',
  });
  const [videoUrl, setVideoUrl] = useState('');
  const [videoBusy, setVideoBusy] = useState(false);
  const [linkedProduct, setLinkedProduct] = useState<ForumProductRef | null>(null);
  const [productQuery, setProductQuery] = useState('');
  const [productOptions, setProductOptions] = useState<ForumProductRef[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [staffReply, setStaffReply] = useState('');
  const [editReply, setEditReply] = useState<{ id: number; text: string } | null>(null);

  const load = useCallback(async () => {
    if (isNew) return;
    const t = await ForumAdminService.thread(id);
    setPost(t.post);
    setReplies(t.replies);
    setLinkedProduct(t.post.product || null);
    setForm({
      title: t.post.title,
      content: t.post.content,
      category_id: t.post.category_id,
      post_type: (t.post.post_type as ForumPostType) || 'discussion',
      engine_spec: t.post.engine_spec || '',
      status: t.post.status,
      is_pinned: t.post.is_pinned,
      is_locked: t.post.is_locked,
      reject_reason: t.post.reject_reason || '',
      review_note: t.post.review_note || '',
      images: t.post.image_list || [],
      videos: t.post.video_list || [],
      product_id: t.post.product_id ? String(t.post.product_id) : '',
    });
  }, [id, isNew]);

  useEffect(() => {
    if (!productPickerOpen) return;
    let alive = true;
    setProductSearching(true);
    const timer = window.setTimeout(() => {
      ForumService.searchProducts(productQuery.trim(), 8)
        .then((items) => {
          if (alive) setProductOptions(items);
        })
        .catch(() => {
          if (alive) setProductOptions([]);
        })
        .finally(() => {
          if (alive) setProductSearching(false);
        });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [productQuery, productPickerOpen]);

  const addVideo = async () => {
    const trimmed = videoUrl.trim();
    if (!trimmed) return;
    setVideoBusy(true);
    try {
      const v = await ForumAdminService.videoPreview(trimmed);
      if (!form.videos.some((x) => x.provider === v.provider && x.video_id === v.video_id)) {
        setForm((cur) => ({ ...cur, videos: [...cur.videos, v] }));
      }
      setVideoUrl('');
      toast.success(L('视频封面已解析', 'Video cover resolved'));
    } catch {
      // handled by API layer
    } finally {
      setVideoBusy(false);
    }
  };

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    const body = { ...form, product_id: form.product_id ? Number(form.product_id) : 0 };
    if (isNew) {
      await ForumAdminService.createPost({ ...body, product_id: body.product_id || null });
      toast.success(L('已发布', 'Published'));
      onChanged();
      onClose();
      return;
    }
    await ForumAdminService.updatePost(id, body);
    toast.success(L('已保存', 'Saved'));
    onChanged();
    void load();
  };

  const author = post?.author;
  const canBan = useMemo(() => author && author.type === 'member' && author.id, [author]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-4xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="font-semibold">{isNew ? L('发布官方帖子（以 Kavten Team 身份）', 'New official topic (as Kavten Team)') : L('编辑帖子', 'Edit topic')}</h2>
          <button type="button" onClick={onClose}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="space-y-3 p-5">
          {author && (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-gray-50 p-3 text-sm">
              <img src={author.avatar_url} alt="" className="h-8 w-8 rounded-full" />
              <span className="font-medium">{author.display_name}</span>
              {author.email ? <span className="text-gray-500">{author.email}</span> : null}
              {author.forum_banned ? <span className="rounded bg-red-100 px-1.5 text-xs text-red-700">{L('已禁言', 'Banned')}</span> : null}
              {canBan ? (
                <span className="ml-auto flex gap-3">
                  <button type="button" onClick={async () => { await ForumAdminService.updateMember(author.id, { forum_banned: !author.forum_banned }); toast.success(L('已更新', 'Updated')); void load(); }} className="inline-flex items-center gap-1 text-red-600">
                    <NoSymbolIcon className="h-4 w-4" />{author.forum_banned ? L('解除禁言', 'Unban') : L('禁止该会员发帖', 'Ban from forum')}
                  </button>
                  <button type="button" onClick={async () => { await ForumAdminService.updateMember(author.id, { clear_avatar: true }); toast.success(L('已重置头像', 'Avatar reset')); void load(); }} className="text-gray-600">{L('重置头像', 'Reset avatar')}</button>
                </span>
              ) : null}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-3">
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) })} className="rounded-md border-gray-300 text-sm">
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={form.post_type} onChange={(e) => setForm({ ...form, post_type: e.target.value as ForumPostType })} className="rounded-md border-gray-300 text-sm">
              <option value="discussion">{L('综合讨论', 'Discussion')}</option>
              <option value="showcase">{L('作品展示', 'Build Showcase')}</option>
              <option value="question">{L('提问求助', 'Help & Question')}</option>
              <option value="guide">{L('教程攻略', 'Workshop Guide')}</option>
            </select>
            {!isNew && (
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ForumStatus })} className="rounded-md border-gray-300 text-sm">
                {(['pending', 'approved', 'rejected', 'hidden'] as const).map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
              </select>
            )}
          </div>
          {/* Searchable Linked Product Picker (auto-groups topic into that product's discussion board) */}
          <div className="rounded-md border border-gray-200 bg-gray-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                <CubeIcon className="h-4 w-4 text-blue-600" />
                {L('归属产品讨论区（关联后自动归类到该产品专区与商品页）', 'Linked Product Board (auto-groups into Product Discussions & PDP)')}
              </span>
              {linkedProduct ? (
                <button
                  type="button"
                  onClick={() => {
                    setLinkedProduct(null);
                    setForm((cur) => ({ ...cur, product_id: '' }));
                  }}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  {L('取消关联', 'Unlink product')}
                </button>
              ) : null}
            </div>
            {linkedProduct ? (
              <div className="mt-2 flex items-center gap-2.5 rounded-md border border-blue-200 bg-white p-2">
                <img
                  src={linkedProduct.image_url ? getProductImageUrl([linkedProduct.image_url], '/images/default-product.svg') : '/images/default-product.svg'}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="truncate font-semibold text-gray-900">{linkedProduct.name}</p>
                  <p className="text-gray-500">ID #{linkedProduct.id}{linkedProduct.sku ? ` · SKU: ${linkedProduct.sku}` : ''}</p>
                </div>
                <a
                  href={forumProductHubPath(linkedProduct)}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
                >
                  {L('查看专区 ↗', 'View board ↗')}
                </a>
              </div>
            ) : (
              <div className="relative mt-2">
                <div className="flex items-center rounded-md border border-gray-300 bg-white px-2.5">
                  <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-gray-400" />
                  <input
                    value={productQuery}
                    onFocus={() => setProductPickerOpen(true)}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setProductPickerOpen(true);
                    }}
                    placeholder={L('搜索商品名称、型号或 SKU 关联到对应产品讨论区…', 'Search product name, model, or SKU to link…')}
                    className="w-full border-0 bg-transparent px-2 py-1.5 text-xs focus:outline-none focus:ring-0"
                  />
                  {productPickerOpen ? (
                    <button
                      type="button"
                      onClick={() => setProductPickerOpen(false)}
                      className="text-xs text-gray-400 hover:text-gray-600"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                {productPickerOpen ? (
                  <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-56 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg">
                    {productSearching ? (
                      <p className="px-3 py-2 text-xs text-gray-500">{L('搜索中…', 'Searching…')}</p>
                    ) : productOptions.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-gray-500">{L('未找到匹配商品', 'No matching products')}</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {productOptions.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setLinkedProduct(item);
                                setForm((cur) => ({ ...cur, product_id: String(item.id) }));
                                setProductQuery('');
                                setProductPickerOpen(false);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-blue-50"
                            >
                              <img
                                src={item.image_url ? getProductImageUrl([item.image_url], '/images/default-product.svg') : '/images/default-product.svg'}
                                alt=""
                                className="h-8 w-8 shrink-0 rounded object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-gray-900">{item.name}</p>
                                <p className="text-[11px] text-gray-500">ID #{item.id}{item.sku ? ` · ${item.sku}` : ''}</p>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_260px]">
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={L('标题', 'Title')} className="w-full rounded-md border-gray-300 text-sm font-medium" />
            <input value={form.engine_spec} onChange={(e) => setForm({ ...form, engine_spec: e.target.value })} placeholder={L('发动机/型号配置（可选）', 'Engine / Kit spec (optional)')} className="w-full rounded-md border-gray-300 text-sm" />
          </div>
          <textarea rows={10} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder={L('正文（支持 ## 标题、**加粗**、![图说](/uploads/...)、[video:youtube:ID]）', 'Content (supports ## headings, **bold**, inline images & videos)')} className="w-full rounded-md border-gray-300 text-sm" />
          {form.images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {form.images.map((src) => (
                <div key={src} className="relative">
                  <img src={src} alt="" className="h-20 w-20 rounded object-cover" />
                  <button type="button" onClick={() => setForm({ ...form, images: form.images.filter((x) => x !== src) })} className="absolute right-0 top-0 rounded-full bg-black/70 p-0.5 text-white"><XMarkIcon className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
          <input
            placeholder={L('添加图片地址（如媒体库 /uploads/media/xxx.jpg），回车添加', 'Add image path (e.g. /uploads/media/x.jpg) and press Enter')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const v = (e.target as HTMLInputElement).value.trim();
                if (v.startsWith('/')) { setForm({ ...form, images: [...form.images, v] }); (e.target as HTMLInputElement).value = ''; }
              }
            }}
            className="w-full rounded-md border-gray-300 text-xs"
          />
          {form.videos.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {form.videos.map((v) => {
                const k = `${v.provider}:${v.video_id}`;
                return (
                  <div key={k} className="flex items-center gap-2 rounded-md border bg-gray-50 p-2 text-xs">
                    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded bg-slate-900">
                      {v.thumbnail_url ? <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover" /> : null}
                      <PlayCircleIcon className="absolute inset-0 m-auto h-5 w-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-800">{v.title || v.url}</p>
                      <p className="text-[11px] uppercase text-gray-500">{v.provider} · {v.video_id}</p>
                    </div>
                    <button type="button" onClick={() => setForm({ ...form, videos: form.videos.filter((x) => `${x.provider}:${x.video_id}` !== k) })} className="text-red-600 hover:underline">{L('移除', 'Remove')}</button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex gap-2">
            <input
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addVideo(); } }}
              placeholder={L('粘贴 YouTube 视频链接，自动抓取封面', 'Paste YouTube URL to attach video cover')}
              className="flex-1 rounded-md border-gray-300 text-xs"
            />
            <button type="button" disabled={videoBusy || !videoUrl.trim()} onClick={() => void addVideo()} className="rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5 text-xs font-medium hover:bg-gray-100 disabled:opacity-50">
              {videoBusy ? L('解析中…', 'Loading…') : L('添加视频', 'Add video')}
            </button>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} />{L('置顶', 'Pinned')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_locked} onChange={(e) => setForm({ ...form, is_locked: e.target.checked })} />{L('锁定（禁止回复）', 'Locked')}</label>
            {post?.reviewed_at ? (
              <span className="ml-auto text-xs text-gray-400">{L('最近审核：', 'Last reviewed: ')}{fmt(post.reviewed_at)}</span>
            ) : null}
          </div>
          {!isNew && (
            <input
              value={form.review_note}
              onChange={(e) => setForm({ ...form, review_note: e.target.value })}
              placeholder={L('内部审核备注（仅后台管理员可见，不展示给会员）', 'Internal moderation note (admin-only)')}
              className="w-full rounded-md border-gray-300 text-xs"
            />
          )}
          {form.status === 'rejected' && (
            <input value={form.reject_reason} onChange={(e) => setForm({ ...form, reject_reason: e.target.value })} placeholder={L('拒绝原因（作者可见）', 'Rejection reason (shown to author)')} className="w-full rounded-md border-gray-300 text-sm" />
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void save()} className="rounded bg-blue-600 px-4 py-2 text-sm text-white">{isNew ? L('发布', 'Publish') : L('保存修改', 'Save')}</button>
            {post && post.status === 'approved' && (
              <a href={forumTopicPath(post)} target="_blank" rel="noreferrer" className="rounded border px-4 py-2 text-sm">{L('前台查看', 'View')}</a>
            )}
            {post && (
              <button type="button" onClick={async () => { if (window.confirm(L('删除帖子及全部回复？不可恢复', 'Delete topic and all replies?'))) { await ForumAdminService.deletePost(post.id); onChanged(); onClose(); } }} className="ml-auto inline-flex items-center gap-1 rounded border border-red-300 px-3 py-2 text-sm text-red-600">
                <TrashIcon className="h-4 w-4" />{L('删除帖子', 'Delete topic')}
              </button>
            )}
          </div>
        </div>

        {!isNew && (
          <div className="border-t p-5">
            <h3 className="mb-3 font-semibold">{L(`回复（${replies.length}）`, `Replies (${replies.length})`)}</h3>
            <ul className="space-y-3">
              {replies.map((r) => (
                <li key={r.id} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <img src={r.author.avatar_url} alt="" className="h-6 w-6 rounded-full" />
                    <span className="font-medium text-gray-800">{r.author.display_name}</span>
                    {r.author.email ? <span>{r.author.email}</span> : null}
                    <span>{fmt(r.created_at)}</span>
                    <span className={`rounded px-1.5 py-0.5 ${STATUS_STYLE[r.status]}`}>{statusLabel(r.status)}</span>
                    {r.open_reports ? <span className="rounded bg-red-100 px-1.5 text-red-700">{L(`${r.open_reports} 条举报`, `${r.open_reports} reports`)}</span> : null}
                  </div>
                  {editReply?.id === r.id ? (
                    <div className="mt-2">
                      <textarea rows={3} value={editReply.text} onChange={(e) => setEditReply({ id: r.id, text: e.target.value })} className="w-full rounded-md border-gray-300 text-sm" />
                      <button type="button" onClick={async () => { await ForumAdminService.updateReply(r.id, { content: editReply.text }); setEditReply(null); void load(); }} className="mt-1 rounded bg-blue-600 px-3 py-1 text-xs text-white">{L('保存', 'Save')}</button>
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-line text-sm">{r.content}</p>
                  )}
                  {r.image_list.length > 0 && <div className="mt-1 flex gap-1">{r.image_list.map((src) => <img key={src} src={src} alt="" className="h-12 w-12 rounded object-cover" />)}</div>}
                  <div className="mt-2 flex gap-3 text-xs">
                    {r.status !== 'approved' && <button type="button" onClick={async () => { await ForumAdminService.updateReply(r.id, { status: 'approved' }); void load(); onChanged(); }} className="text-green-700">{L('通过', 'Approve')}</button>}
                    {r.status !== 'hidden' && <button type="button" onClick={async () => { await ForumAdminService.updateReply(r.id, { status: 'hidden' }); void load(); onChanged(); }} className="text-gray-600">{L('隐藏', 'Hide')}</button>}
                    <button type="button" onClick={() => setEditReply({ id: r.id, text: r.content })} className="text-blue-600">{L('编辑', 'Edit')}</button>
                    <button type="button" onClick={async () => { if (window.confirm(L('删除回复？', 'Delete reply?'))) { await ForumAdminService.deleteReply(r.id); void load(); onChanged(); } }} className="text-red-600">{L('删除', 'Delete')}</button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <textarea rows={3} value={staffReply} onChange={(e) => setStaffReply(e.target.value)} placeholder={L('以 Kavten Team 官方身份回复…', 'Reply as Kavten Team…')} className="w-full rounded-md border-gray-300 text-sm" />
              <button type="button" disabled={!staffReply.trim()} onClick={async () => { await ForumAdminService.staffReply(id as number, staffReply); setStaffReply(''); toast.success(L('已回复', 'Replied')); void load(); onChanged(); }} className="mt-1 rounded bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50">{L('官方回复', 'Post staff reply')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
