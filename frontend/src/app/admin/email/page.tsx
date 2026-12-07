'use client';

import { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  EnvelopeIcon,
  EnvelopeOpenIcon,
  PencilSquareIcon,
  PaperAirplaneIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  StarIcon,
  TrashIcon,
  PaperClipIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  Cog6ToothIcon,
  InboxIcon,
  MegaphoneIcon,
  PlusIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  FolderIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  EmailService,
  type EmailAccountView,
  type WebmailFolder,
  type WebmailMessageSummary,
  type WebmailMessageDetail,
  type EmailSettings,
} from '@/services/email.service';
import WebmailComposeModal, { type ComposePreset } from '@/components/admin/email/WebmailComposeModal';
import EmailAccountsPanel from '@/components/admin/email/EmailAccountsPanel';
import { useAuth } from '@/hooks/useAuth';

type TopTab = 'webmail' | 'accounts' | 'notifications' | 'broadcast';

function formatMailTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

function AdminEmailPageInner() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<TopTab>('webmail');
  const [accounts, setAccounts] = useState<EmailAccountView[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);

  // Selected account ('all' = Unified Inbox across sales@, service@, etc.)
  const initialAcctParam = searchParams.get('account_id');
  const [selectedAccountId, setSelectedAccountId] = useState<number | 'all'>(
    initialAcctParam && Number(initialAcctParam) > 0 ? Number(initialAcctParam) : 'all'
  );
  const [folders, setFolders] = useState<WebmailFolder[]>([]);
  const [selectedFolder, setSelectedFolder] = useState('INBOX');

  // Message list
  const [messages, setMessages] = useState<WebmailMessageSummary[]>([]);
  const [messagesTotal, setMessagesTotal] = useState(0);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [listWarnings, setListWarnings] = useState<string[]>([]);

  // Active reading pane
  const [selectedMsgKey, setSelectedMsgKey] = useState<string>('');
  const [detail, setDetail] = useState<WebmailMessageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'html' | 'text'>('html');

  // Compose / Reply Modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePreset, setComposePreset] = useState<ComposePreset | null>(null);

  // Notification settings tab state
  const [notifSettings, setNotifSettings] = useState<EmailSettings | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);
  const [testTo, setTestTo] = useState('bobkelly1314@gmail.com');
  const [sendingTest, setSendingTest] = useState(false);

  // Broadcast tab state
  const [bcSubject, setBcSubject] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcTestTo, setBcTestTo] = useState('');
  const [bcSending, setBcSending] = useState(false);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const list = await EmailService.listAccounts();
      setAccounts(list || []);
    } catch (err: any) {
      toast.error(err?.message || '加载邮箱列表失败');
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadNotifSettings = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const s = await EmailService.getSettings();
      setNotifSettings(s);
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAccounts();
    loadNotifSettings();
  }, [loadAccounts, loadNotifSettings]);

  const configuredAccounts = useMemo(() => accounts.filter((a) => a.is_configured), [accounts]);

  const loadFolders = useCallback(async () => {
    if (configuredAccounts.length === 0) {
      setFolders([{ id: 'INBOX', name: 'INBOX', label: '收件箱', role: 'inbox', total: 0, unread: 0 }]);
      return;
    }
    try {
      const f = await EmailService.webmailFolders(selectedAccountId);
      setFolders(f || []);
    } catch {
      setFolders([{ id: 'INBOX', name: 'INBOX', label: '收件箱', role: 'inbox', total: 0, unread: 0 }]);
    }
  }, [selectedAccountId, configuredAccounts.length]);

  const loadMessages = useCallback(async () => {
    if (configuredAccounts.length === 0) {
      setMessages([]);
      setMessagesTotal(0);
      return;
    }
    setMessagesLoading(true);
    try {
      const res = await EmailService.webmailMessages({
        account_id: selectedAccountId,
        folder: selectedFolder,
        page,
        page_size: 25,
        q: searchQuery,
        unread_only: unreadOnly,
      });
      setMessages(res.messages || []);
      setMessagesTotal(res.total || 0);
      setListWarnings(res.warnings || []);
    } catch (err: any) {
      toast.error(err?.message || '拉取邮件列表失败');
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }, [selectedAccountId, selectedFolder, page, searchQuery, unreadOnly, configuredAccounts.length]);

  useEffect(() => {
    if (tab === 'webmail') {
      loadFolders();
      loadMessages();
    }
  }, [tab, loadFolders, loadMessages]);

  const handleOpenMessage = async (m: WebmailMessageSummary) => {
    const key = `${m.account_id}:${m.folder}:${m.id}`;
    setSelectedMsgKey(key);
    setDetailLoading(true);
    setViewMode('html');
    try {
      const d = await EmailService.webmailMessageDetail(m.account_id, m.folder, m.id);
      setDetail(d);
      setMessages((prev) =>
        prev.map((x) => (x.account_id === m.account_id && x.id === m.id ? { ...x, is_read: true } : x))
      );
    } catch (err: any) {
      toast.error(err?.message || '读取邮件正文失败');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleStar = async (m: WebmailMessageSummary, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = !m.is_starred;
    setMessages((prev) =>
      prev.map((x) => (x.account_id === m.account_id && x.id === m.id ? { ...x, is_starred: next } : x))
    );
    if (detail && detail.account_id === m.account_id && detail.id === m.id) {
      setDetail({ ...detail, is_starred: next });
    }
    try {
      await EmailService.webmailUpdateFlags(m.id, { account_id: m.account_id, folder: m.folder, starred: next });
    } catch {
      toast.error('更新星标失败');
    }
  };

  const handleToggleRead = async (m: WebmailMessageSummary, seen: boolean) => {
    setMessages((prev) =>
      prev.map((x) => (x.account_id === m.account_id && x.id === m.id ? { ...x, is_read: seen } : x))
    );
    try {
      await EmailService.webmailUpdateFlags(m.id, { account_id: m.account_id, folder: m.folder, seen });
      toast.success(seen ? '已标为已读' : '已标为未读');
    } catch {
      toast.error('更新状态失败');
    }
  };

  const handleDeleteMessage = async (m: WebmailMessageSummary) => {
    if (!window.confirm(`确定删除邮件「${m.subject}」？`)) return;
    try {
      await EmailService.webmailDeleteMessage(m.account_id, m.folder, m.id, false);
      toast.success('已移至回收站');
      setMessages((prev) => prev.filter((x) => !(x.account_id === m.account_id && x.id === m.id)));
      if (detail && detail.account_id === m.account_id && detail.id === m.id) {
        setDetail(null);
        setSelectedMsgKey('');
      }
    } catch (err: any) {
      toast.error(err?.message || '删除失败');
    }
  };

  const openReply = (mode: 'reply' | 'replyAll' | 'forward') => {
    if (!detail) return;
    const targetAddr = detail.reply_to || detail.from_email;
    const origQuote = `\n\n-------- Original Message --------\nFrom: ${detail.from_name ? `${detail.from_name} <${detail.from_email}>` : detail.from_email}\nDate: ${new Date(detail.date).toLocaleString()}\nSubject: ${detail.subject}\n\n${detail.text_body || '(HTML content)'}`;
    if (mode === 'forward') {
      setComposePreset({
        accountId: detail.account_id,
        to: '',
        subject: detail.subject.toLowerCase().startsWith('fwd:') ? detail.subject : `Fwd: ${detail.subject}`,
        text: origQuote,
        modeLabel: `转发邮件（使用 ${detail.account_email}）`,
      });
    } else {
      const ccAddresses =
        mode === 'replyAll'
          ? [...(detail.to || []), ...(detail.cc || [])]
              .filter((x) => !x.toLowerCase().includes(detail.account_email.toLowerCase()))
              .join(', ')
          : '';
      setComposePreset({
        accountId: detail.account_id,
        to: targetAddr,
        cc: ccAddresses,
        subject: detail.subject.toLowerCase().startsWith('re:') ? detail.subject : `Re: ${detail.subject}`,
        text: origQuote,
        inReplyTo: detail.message_id,
        references: detail.message_id,
        modeLabel: mode === 'replyAll' ? `回复全部（自动使用 ${detail.account_email}）` : `回复邮件（自动使用 ${detail.account_email}）`,
      });
    }
    setComposeOpen(true);
  };

  const handleDownloadAttachment = async (attId: string, filename: string) => {
    if (!detail) return;
    try {
      const { blob } = await EmailService.webmailDownloadAttachment(detail.account_id, detail.folder, detail.id, attId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('下载附件失败');
    }
  };

  const handleSaveNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifSettings) return;
    setSavingNotif(true);
    try {
      await EmailService.updateSettings({
        enabled: true,
        shipping_notifications_enabled: notifSettings.shipping_notifications_enabled,
        order_created_notifications_enabled: notifSettings.order_created_notifications_enabled,
        order_paid_notifications_enabled: notifSettings.order_paid_notifications_enabled,
        order_notifications_enabled: notifSettings.order_created_notifications_enabled || notifSettings.order_paid_notifications_enabled,
        order_notification_emails: notifSettings.order_notification_emails,
        contact_notifications_enabled: notifSettings.contact_notifications_enabled,
        contact_notification_emails: notifSettings.contact_notification_emails,
        verification_enabled: notifSettings.verification_enabled,
        marketing_enabled: notifSettings.marketing_enabled,
      });
      toast.success('通知与自动推送配置已保存');
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleSendTest = async () => {
    if (!testTo.trim()) return;
    setSendingTest(true);
    try {
      await EmailService.sendTest(testTo.trim());
      toast.success(`测试邮件已发送到 ${testTo.trim()}！`);
    } catch (err: any) {
      toast.error(err?.message || '发送失败，请先在「邮箱账号」填好密码');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcSubject.trim() || !bcBody.trim()) {
      toast.error('请填写主题与内容');
      return;
    }
    setBcSending(true);
    try {
      const res = await EmailService.broadcast({
        subject: bcSubject.trim(),
        text: bcBody,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#111827;white-space:pre-wrap">${bcBody.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`,
        test_to: bcTestTo.trim() || undefined,
      });
      toast.success(`群发完成：成功 ${res.sent || 0} 封，失败 ${res.failed || 0} 封`);
    } catch (err: any) {
      toast.error(err?.message || '群发失败');
    } finally {
      setBcSending(false);
    }
  };

  // Build safe sandboxed HTML document for reading pane
  const iframeDoc = useMemo(() => {
    if (!detail) return '';
    if (viewMode === 'text' || !detail.html_body) {
      const esc = (detail.text_body || '(无文本内容)')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:16px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.65;color:#111827;white-space:pre-wrap;word-break:break-word;}</style></head><body>${esc}</body></html>`;
    }
    const stripped = detail.html_body.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:16px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.6;color:#111827;overflow-wrap:break-word;}img{max-width:100%;height:auto;}</style></head><body>${stripped}</body></html>`;
  }, [detail, viewMode]);

  return (
    <AdminLayout>
      <div className="space-y-4">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <EnvelopeIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Kavten 企业邮局（多邮箱协同 · QQ 实时推送）</h1>
              <p className="text-xs text-gray-500">
                支持聚合/分箱收发 <code>sales@kavten.com</code>、<code>service@kavten.com</code> 及更多扩展邮箱，回复自动匹配对应发件身份
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-gray-100 p-1">
              {[
                { key: 'webmail' as TopTab, label: '收发邮局', icon: InboxIcon },
                { key: 'accounts' as TopTab, label: `邮箱与QQ推送 (${accounts.length})`, icon: Cog6ToothIcon },
                ...(isAdmin ? [{ key: 'notifications' as TopTab, label: '系统自动通知', icon: CheckCircleIcon }] : []),
                ...(isAdmin ? [{ key: 'broadcast' as TopTab, label: '营销群发', icon: MegaphoneIcon }] : []),
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      active ? 'bg-white text-slate-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Setup Prompt if no mailbox has password yet */}
        {!accountsLoading && configuredAccounts.length === 0 && tab === 'webmail' && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ExclamationTriangleIcon className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <p className="font-bold text-sm">请先填入 sales@kavten.com 与 service@kavten.com 的邮箱密码即可一键启用全功能邮局！</p>
                <p className="mt-1">
                  服务器地址 <code>mail.vcocncspare.com</code>（IMAP 993 / SMTP 465）与 QQ 自动推送目标 <code>836644146@qq.com</code> 均已为你预置完毕，只需填入密码并点测试即可立即收发邮件与自动推送 QQ。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
            >
              立即填写邮箱密码 →
            </button>
          </div>
        )}

        {/* TAB 1: THUNDERBIRD / ALIMAIL 3-PANE WEBMAIL */}
        {tab === 'webmail' && (
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[650px] lg:h-[calc(100vh-200px)]">
            {/* PANE 1: Left Sidebar — Compose, Accounts Switcher, Folders */}
            <div className="lg:col-span-3 xl:col-span-2 border-b lg:border-b-0 lg:border-r border-gray-200 bg-slate-50/70 flex flex-col overflow-y-auto p-3 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setComposePreset({
                    accountId: typeof selectedAccountId === 'number' ? selectedAccountId : undefined,
                    modeLabel: '写新邮件',
                  });
                  setComposeOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 transition-colors"
              >
                <PencilSquareIcon className="h-4 w-4" />
                写新邮件
              </button>

              {/* Accounts List */}
              <div>
                <div className="flex items-center justify-between px-2 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">邮箱账号切换</span>
                  <button
                    type="button"
                    onClick={() => setTab('accounts')}
                    className="text-[11px] font-medium text-red-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    <PlusIcon className="h-3 w-3" /> 管理
                  </button>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAccountId('all');
                      setSelectedFolder('INBOX');
                      setPage(1);
                    }}
                    className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                      selectedAccountId === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'text-gray-700 hover:bg-gray-200/70'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <InboxIcon className="h-4 w-4 shrink-0" />
                      全部邮箱（聚合）
                    </span>
                    <span className="text-[10px] opacity-80">{configuredAccounts.length}</span>
                  </button>

                  {accounts.map((a) => {
                    const active = selectedAccountId === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setSelectedAccountId(a.id);
                          setSelectedFolder('INBOX');
                          setPage(1);
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: a.badge_color || '#dc2626' }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{a.role === 'service' ? '客服 service@' : a.role === 'sales' ? '销售 sales@' : a.name}</div>
                            <div className="text-[10px] text-gray-500 truncate">{a.email}</div>
                          </div>
                        </div>
                        {!a.is_configured && (
                          <span className="text-[10px] rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 shrink-0">待配置</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Folders List */}
              <div>
                <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">文件夹</p>
                <div className="space-y-0.5">
                  {folders.map((f) => {
                    const active = selectedFolder === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setSelectedFolder(f.id);
                          setPage(1);
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-red-50 text-red-700 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <FolderIcon className="h-4 w-4 shrink-0 opacity-70" />
                          <span className="truncate">{f.label}</span>
                        </span>
                        {f.unread > 0 && (
                          <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {f.unread}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* PANE 2: Middle — Searchable Mail List */}
            <div className="lg:col-span-4 xl:col-span-4 border-b lg:border-b-0 lg:border-r border-gray-200 flex flex-col min-h-0">
              <div className="p-3 border-b border-gray-200 space-y-2 bg-white">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSearchQuery(searchInput);
                    setPage(1);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative flex-1">
                    <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="搜索发件人、主题、订单号..."
                      className="w-full rounded-lg border border-gray-300 pl-8 pr-3 py-1.5 text-xs focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadFolders();
                      loadMessages();
                    }}
                    className="rounded-lg border border-gray-300 p-1.5 text-gray-600 hover:bg-gray-50"
                    title="刷新收信"
                  >
                    <ArrowPathIcon className={`h-4 w-4 ${messagesLoading ? 'animate-spin' : ''}`} />
                  </button>
                </form>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-1.5 text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={unreadOnly}
                      onChange={(e) => {
                        setUnreadOnly(e.target.checked);
                        setPage(1);
                      }}
                      className="rounded border-gray-300 text-red-600"
                    />
                    仅看未读
                  </label>
                  <span className="text-[11px] text-gray-400">共 {messagesTotal} 封</span>
                </div>

                {listWarnings.length > 0 && (
                  <div className="rounded bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                    {listWarnings.join('；')}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
                {messagesLoading ? (
                  <div className="p-8 text-center text-xs text-gray-500">正在同步邮件列表...</div>
                ) : messages.length === 0 ? (
                  <div className="p-10 text-center text-xs text-gray-400">
                    <InboxIcon className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    当前文件夹暂无邮件
                  </div>
                ) : (
                  messages.map((m) => {
                    const key = `${m.account_id}:${m.folder}:${m.id}`;
                    const active = selectedMsgKey === key;
                    return (
                      <div
                        key={key}
                        onClick={() => handleOpenMessage(m)}
                        className={`cursor-pointer px-3.5 py-3 transition-colors ${
                          active
                            ? 'bg-red-50/70 border-l-4 border-l-red-600'
                            : !m.is_read
                            ? 'bg-blue-50/30 hover:bg-gray-50'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!m.is_read && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />}
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0"
                              style={{ backgroundColor: m.account_color || '#dc2626' }}
                            >
                              {m.account_role === 'service' ? 'SERVICE' : m.account_role === 'sales' ? 'SALES' : m.account_email.split('@')[0].toUpperCase()}
                            </span>
                            <span className={`text-xs truncate ${!m.is_read ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>
                              {m.from_name || m.from_email || '(未知发件人)'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {m.has_attachments && <PaperClipIcon className="h-3.5 w-3.5 text-gray-400" />}
                            <span className="text-[11px] text-gray-400">{formatMailTime(m.date)}</span>
                            <button type="button" onClick={(e) => handleToggleStar(m, e)} className="text-gray-300 hover:text-amber-500">
                              {m.is_starred ? <StarIconSolid className="h-3.5 w-3.5 text-amber-500" /> : <StarIcon className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>
                        <div className={`text-xs truncate ${!m.is_read ? 'font-bold text-gray-900' : 'text-gray-700'}`}>
                          {m.subject}
                        </div>
                        <div className="text-[11px] text-gray-400 truncate mt-0.5">{m.from_email}</div>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedAccountId !== 'all' && messagesTotal > 25 && (
                <div className="px-3 py-2 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-gray-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    上一页
                  </button>
                  <span className="text-gray-500">第 {page} 页</span>
                  <button
                    type="button"
                    disabled={page * 25 >= messagesTotal}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded border border-gray-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    下一页
                  </button>
                </div>
              )}
            </div>

            {/* PANE 3: Right — Reading Pane + Reply/Forward Actions */}
            <div className="lg:col-span-5 xl:col-span-6 flex flex-col min-h-0 bg-white">
              {detailLoading ? (
                <div className="flex-1 flex items-center justify-center text-sm text-gray-500">正在加载邮件正文与附件...</div>
              ) : !detail ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-gray-400">
                  <EnvelopeOpenIcon className="h-12 w-12 mb-3 opacity-30" />
                  <p className="text-sm font-medium text-gray-600">点击左侧任意邮件开始阅读</p>
                  <p className="text-xs mt-1">回复时会自动锁定对应的 <code>sales@</code> 或 <code>service@</code> 发件身份，也可一键切换</p>
                </div>
              ) : (
                <>
                  {/* Action Toolbar */}
                  <div className="px-5 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openReply('reply')}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                        用 {detail.account_email.split('@')[0]}@ 回复
                      </button>
                      <button
                        type="button"
                        onClick={() => openReply('replyAll')}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        回复全部
                      </button>
                      <button
                        type="button"
                        onClick={() => openReply('forward')}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        <ArrowUturnRightIcon className="h-3.5 w-3.5" />
                        转发
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewMode((v) => (v === 'html' ? 'text' : 'html'))}
                        className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50"
                      >
                        {viewMode === 'html' ? '纯文本视图' : '网页视图'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRead(detail, false)}
                        className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-50"
                      >
                        标为未读
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(detail)}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                        title="删除邮件"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Header Metadata */}
                  <div className="px-5 py-4 border-b border-gray-100 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-base font-bold text-gray-900 leading-snug">{detail.subject}</h2>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0"
                        style={{ backgroundColor: detail.account_color || '#dc2626' }}
                      >
                        收件箱: {detail.account_email}
                      </span>
                    </div>
                    <div className="text-xs text-gray-600 space-y-0.5">
                      <div>
                        <span className="text-gray-400">发件人：</span>
                        <strong className="text-gray-900">{detail.from_name || detail.from_email}</strong>{' '}
                        <span className="font-mono text-gray-500">&lt;{detail.from_email}&gt;</span>
                      </div>
                      {detail.to && detail.to.length > 0 && (
                        <div className="truncate">
                          <span className="text-gray-400">收件人：</span>
                          <span>{detail.to.join(', ')}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-gray-400">时间：</span>
                        <span>{new Date(detail.date).toLocaleString('zh-CN')}</span>
                      </div>
                    </div>

                    {/* Attachments */}
                    {detail.attachments && detail.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {detail.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => handleDownloadAttachment(att.id, att.filename)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <PaperClipIcon className="h-3.5 w-3.5 text-red-600" />
                            <span className="max-w-[180px] truncate">{att.filename}</span>
                            <span className="text-[10px] text-gray-400">({Math.max(1, Math.round(att.size / 1024))} KB)</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Email Body Iframe */}
                  <div className="flex-1 min-h-[360px]">
                    <iframe
                      title="Email Body"
                      sandbox="allow-same-origin allow-popups"
                      srcDoc={iframeDoc}
                      className="w-full h-full border-0 bg-white"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ACCOUNTS & QQ AUTO-FORWARD */}
        {tab === 'accounts' && <EmailAccountsPanel accounts={accounts} onRefresh={loadAccounts} />}

        {/* TAB 3: SYSTEM TRANSACTIONAL NOTIFICATIONS */}
        {tab === 'notifications' && isAdmin && notifSettings && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleSaveNotif} className="lg:col-span-2 rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-base font-bold text-gray-900">商城系统邮件 & QQ 订单/咨询推送开关</h2>
                <p className="text-xs text-gray-500 mt-1">
                  只要你在「邮箱与QQ推送」里配置了 <code>sales@</code> 或 <code>service@</code> 的密码，系统会自动用 <strong>sales@</strong> 发订单确认、用 <strong>service@</strong> 发排单/质检/发货/送达/测评邀请邮件，并自动推送提醒到你的 QQ 邮箱。
                </p>
              </div>

              <div className="space-y-3 text-sm">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(notifSettings.order_paid_notifications_enabled)}
                    onChange={(e) => setNotifSettings({ ...notifSettings, order_paid_notifications_enabled: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>客户付款成功时，自动发送「新订单已付款」提醒到我的 QQ（带 [Kavten 销售/订单] 标识）</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(notifSettings.order_created_notifications_enabled)}
                    onChange={(e) => setNotifSettings({ ...notifSettings, order_created_notifications_enabled: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>客户创建订单（含未付款草稿）时也提醒我</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(notifSettings.shipping_notifications_enabled)}
                    onChange={(e) => setNotifSettings({ ...notifSettings, shipping_notifications_enabled: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>订单排单、质检打包、发货填单号、送达时默认给客户发精美进度邮件</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(notifSettings.contact_notifications_enabled)}
                    onChange={(e) => setNotifSettings({ ...notifSettings, contact_notifications_enabled: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>客户在网站 Contact 留言时，自动推送到我的 QQ（带 [Kavten 客服/联系消息] 标识）</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">订单提醒接收邮箱（默认 QQ）</label>
                  <input
                    type="text"
                    value={notifSettings.order_notification_emails || ''}
                    onChange={(e) => setNotifSettings({ ...notifSettings, order_notification_emails: e.target.value })}
                    placeholder="836644146@qq.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">客服联系提醒接收邮箱（默认 QQ）</label>
                  <input
                    type="text"
                    value={notifSettings.contact_notification_emails || ''}
                    onChange={(e) => setNotifSettings({ ...notifSettings, contact_notification_emails: e.target.value })}
                    placeholder="836644146@qq.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={savingNotif}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingNotif ? '保存中...' : '保存通知设置'}
                </button>
              </div>
            </form>

            {/* Quick Send Test Card */}
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-gray-900">一键发信通道测试</h3>
              <p className="text-xs text-gray-500">发送一封测试邮件到指定邮箱（例如你的 Gmail 或 QQ），立刻验证发信链路。</p>
              <input
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="bobkelly1314@gmail.com"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={sendingTest}
                onClick={handleSendTest}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <PaperAirplaneIcon className="h-4 w-4" />
                {sendingTest ? '发送中...' : '发送测试邮件'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: MARKETING BROADCAST */}
        {tab === 'broadcast' && isAdmin && (
          <form onSubmit={handleSendBroadcast} className="max-w-3xl rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">客户群发邮件（新品发布 / 促销通知）</h2>
              <p className="text-xs text-gray-500 mt-1">可先填「测试接收邮箱」发给自己预览，留空则发给全部订阅客户。</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">测试接收邮箱（选填，填了则只发给此邮箱）</label>
              <input type="email" value={bcTestTo} onChange={(e) => setBcTestTo(e.target.value)} placeholder="bobkelly1314@gmail.com" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">邮件主题 *</label>
              <input type="text" value={bcSubject} onChange={(e) => setBcSubject(e.target.value)} placeholder="New TOYAN V8 & Stirling Models Restocked at Kavten!" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">正文内容 *</label>
              <textarea rows={8} value={bcBody} onChange={(e) => setBcBody(e.target.value)} placeholder="输入营销邮件内容..." className="w-full rounded-lg border border-gray-300 p-3 text-sm" required />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={bcSending} className="rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                {bcSending ? '发送中...' : bcTestTo ? '发送测试预览' : '开始群发'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Compose / Reply Modal */}
      <WebmailComposeModal
        open={composeOpen}
        accounts={accounts}
        preset={composePreset}
        onClose={() => setComposeOpen(false)}
        onSent={() => {
          loadMessages();
          loadFolders();
        }}
      />
    </AdminLayout>
  );
}

export default function AdminEmailPage() {
  return (
    <Suspense
      fallback={
        <AdminLayout>
          <div className="p-10 text-center text-sm text-gray-500">加载 Kavten 企业邮局...</div>
        </AdminLayout>
      }
    >
      <AdminEmailPageInner />
    </Suspense>
  );
}
