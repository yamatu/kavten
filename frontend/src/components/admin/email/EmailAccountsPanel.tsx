'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  BellAlertIcon,
  XMarkIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import {
  EmailService,
  type EmailAccountView,
  type EmailForwardLog,
} from '@/services/email.service';

interface Props {
  accounts: EmailAccountView[];
  onRefresh: () => void;
}

const PRESETS = [
  { label: 'Kavten 邮局 (mail.vcocncspare.com)', provider: 'imap_smtp', imapHost: 'mail.vcocncspare.com', imapPort: 993, smtpHost: 'mail.vcocncspare.com', smtpPort: 465, tls: 'ssl' },
  { label: '阿里云企业邮 (IMAP/SMTP)', provider: 'imap_smtp', imapHost: 'imap.qiye.aliyun.com', imapPort: 993, smtpHost: 'smtp.qiye.aliyun.com', smtpPort: 465, tls: 'ssl' },
  { label: '腾讯企业邮 (IMAP/SMTP)', provider: 'imap_smtp', imapHost: 'imap.exmail.qq.com', imapPort: 993, smtpHost: 'smtp.exmail.qq.com', smtpPort: 465, tls: 'ssl' },
  { label: '阿里邮箱 Open API', provider: 'alimail', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, tls: 'ssl' },
];

export default function EmailAccountsPanel({ accounts, onRefresh }: Props) {
  const [logs, setLogs] = useState<EmailForwardLog[]>([]);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmailAccountView | null>(null);

  const [name, setName] = useState('');
  const [role, setRole] = useState('general');
  const [badgeColor, setBadgeColor] = useState('#0f766e');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('Kavten');
  const [provider, setProvider] = useState('imap_smtp');
  const [smtpHost, setSmtpHost] = useState('mail.vcocncspare.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpTls, setSmtpTls] = useState('ssl');
  const [imapHost, setImapHost] = useState('mail.vcocncspare.com');
  const [imapPort, setImapPort] = useState('993');
  const [imapUser, setImapUser] = useState('');
  const [imapPass, setImapPass] = useState('');
  const [imapTls, setImapTls] = useState(true);
  const [aliEndpoint, setAliEndpoint] = useState('https://alimail-cn.aliyuncs.com');
  const [aliClientId, setAliClientId] = useState('');
  const [aliSecret, setAliSecret] = useState('');
  const [forwardEnabled, setForwardEnabled] = useState(true);
  const [forwardTo, setForwardTo] = useState('836644146@qq.com');
  const [forwardPrefix, setForwardPrefix] = useState('');
  const [signatureText, setSignatureText] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadLogs = useCallback(async () => {
    try {
      const rows = await EmailService.listForwardLogs();
      setLogs(rows || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRole('general');
    setBadgeColor('#0f766e');
    setEmail('');
    setDisplayName('Kavten');
    setProvider('imap_smtp');
    setSmtpHost('mail.vcocncspare.com');
    setSmtpPort('465');
    setSmtpUser('');
    setSmtpPass('');
    setSmtpTls('ssl');
    setImapHost('mail.vcocncspare.com');
    setImapPort('993');
    setImapUser('');
    setImapPass('');
    setImapTls(true);
    setAliEndpoint('https://alimail-cn.aliyuncs.com');
    setAliClientId('');
    setAliSecret('');
    setForwardEnabled(true);
    setForwardTo('836644146@qq.com');
    setForwardPrefix('');
    setSignatureText('');
    setIsDefault(false);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (a: EmailAccountView) => {
    setEditing(a);
    setName(a.name || '');
    setRole(a.role || 'general');
    setBadgeColor(a.badge_color || '#dc2626');
    setEmail(a.email || '');
    setDisplayName(a.display_name || 'Kavten');
    setProvider(a.provider || 'imap_smtp');
    setSmtpHost(a.smtp_host || 'mail.vcocncspare.com');
    setSmtpPort(String(a.smtp_port || 465));
    setSmtpUser(a.smtp_username || a.email || '');
    setSmtpPass('');
    setSmtpTls(a.smtp_tls_mode || 'ssl');
    setImapHost(a.imap_host || a.smtp_host || 'mail.vcocncspare.com');
    setImapPort(String(a.imap_port || 993));
    setImapUser(a.imap_username || a.email || '');
    setImapPass('');
    setImapTls(a.imap_tls !== false);
    setAliEndpoint(a.alimail_endpoint || 'https://alimail-cn.aliyuncs.com');
    setAliClientId(a.alimail_client_id || '');
    setAliSecret('');
    setForwardEnabled(a.forward_enabled !== false);
    setForwardTo(a.forward_to || '836644146@qq.com');
    setForwardPrefix(a.forward_prefix || '');
    setSignatureText(a.signature_text || '');
    setIsDefault(Boolean(a.is_default));
    setIsActive(a.is_active !== false);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('请填写邮箱地址');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim() || email.trim(),
        role,
        badge_color: badgeColor,
        email: email.trim(),
        display_name: displayName.trim() || 'Kavten',
        reply_to: email.trim(),
        provider,
        smtp_host: smtpHost.trim(),
        smtp_port: Number(smtpPort) || 465,
        smtp_username: smtpUser.trim() || email.trim(),
        smtp_password: smtpPass.trim() || undefined,
        smtp_tls_mode: smtpTls,
        imap_host: imapHost.trim() || smtpHost.trim(),
        imap_port: Number(imapPort) || 993,
        imap_username: imapUser.trim() || email.trim(),
        imap_password: imapPass.trim() || undefined,
        imap_tls: imapTls,
        alimail_endpoint: aliEndpoint.trim(),
        alimail_client_id: aliClientId.trim(),
        alimail_client_secret: aliSecret.trim() || undefined,
        forward_enabled: forwardEnabled,
        forward_to: forwardTo.trim(),
        forward_prefix: forwardPrefix.trim() || `[Kavten ${role === 'service' ? '客服' : role === 'sales' ? '销售' : ''} ${email.split('@')[0]}@]`,
        signature_text: signatureText,
        signature_html: signatureText
          ? `<div style="margin-top:16px;font-size:13px;color:#4b5563;white-space:pre-wrap">${signatureText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
          : '',
        is_default: isDefault,
        is_active: isActive,
      };
      if (editing) {
        await EmailService.updateAccount(editing.id, payload);
        toast.success(`邮箱 ${email} 已保存`);
      } else {
        await EmailService.createAccount(payload);
        toast.success(`已新增邮箱 ${email}`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (a: EmailAccountView) => {
    setTestingId(a.id);
    try {
      const res = await EmailService.testAccount(a.id);
      if (res.imap_ok && res.smtp_ok) {
        toast.success(`${a.email} 连接成功！收件箱共 ${res.inbox_total ?? 0} 封（未读 ${res.inbox_unread ?? 0} 封）`);
      } else {
        toast.error(`连接检测未通过：${res.imap_error || res.smtp_error || res.error || '请检查主机与密码'}`);
      }
    } catch (err: any) {
      toast.error(err?.message || '连接测试失败');
    } finally {
      setTestingId(null);
    }
  };

  const handleSyncForward = async (a: EmailAccountView, testLatest: boolean) => {
    setSyncingId(a.id);
    try {
      const res = await EmailService.syncForwardAccount(a.id, testLatest);
      if (res.baselined) {
        toast.success(`${a.email} 已完成首次基线同步（UID #${res.last_seen_uid}），之后新收到的邮件将自动抄送推送到 ${a.forward_to}`);
      } else if (res.forwarded > 0) {
        toast.success(`已向 ${a.forward_to} 推送 ${res.forwarded} 封新邮件（带 ${a.forward_prefix} 标识）！`);
      } else {
        toast.success(`${a.email} 同步完成，暂无新的未推送邮件`);
      }
      loadLogs();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '同步推送失败');
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-gray-900">多邮箱管理 & 自动推送到 QQ 邮箱（836644146@qq.com）</h2>
          <p className="mt-1 text-xs text-gray-500">
            系统已预置 <strong>sales@kavten.com（销售/订单）</strong> 与 <strong>service@kavten.com（售后/客服）</strong>，支持无限扩展第 3、第 4 个邮箱。后台每 60 秒自动拉取新邮件，并按颜色与主题前缀 <code>[Kavten 销售 sales@]</code> / <code>[Kavten 客服 service@]</code> 区分抄送至你的 QQ 邮箱。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <PlusIcon className="h-4 w-4" />
          添加更多邮箱
        </button>
      </div>

      {/* Account Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {accounts.map((a) => (
          <div key={a.id} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white font-bold text-sm shrink-0"
                    style={{ backgroundColor: a.badge_color || '#dc2626' }}
                  >
                    {a.role === 'service' ? '客服' : a.role === 'sales' ? '销售' : '邮箱'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900">{a.name}</h3>
                      {a.is_default && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">默认发件</span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-gray-600">{a.email}</p>
                  </div>
                </div>
                {a.is_configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <CheckCircleIcon className="h-3.5 w-3.5" /> 已配置密码
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    <ExclamationTriangleIcon className="h-3.5 w-3.5" /> 待填邮箱密码
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-100">
                <div>
                  <span className="text-gray-400">收发协议：</span>
                  <span className="font-medium text-gray-800">{a.provider === 'alimail' ? 'AliMail API' : `IMAP:${a.imap_port} / SMTP:${a.smtp_port}`}</span>
                </div>
                <div>
                  <span className="text-gray-400">服务器：</span>
                  <span className="font-mono text-gray-800">{a.provider === 'alimail' ? 'alimail-cn' : a.smtp_host}</span>
                </div>
                <div className="col-span-2 flex items-center gap-1.5 pt-1 border-t border-slate-200/70">
                  <BellAlertIcon className={`h-4 w-4 shrink-0 ${a.forward_enabled ? 'text-red-600' : 'text-gray-400'}`} />
                  {a.forward_enabled ? (
                    <span className="text-gray-700">
                      自动抄送至 <strong className="text-slate-900">{a.forward_to}</strong> · 前缀{' '}
                      <code className="rounded bg-white px-1.5 py-0.5 border border-gray-200 text-[11px]">{a.forward_prefix}</code>
                    </span>
                  ) : (
                    <span className="text-gray-400">已关闭自动抄送推送</span>
                  )}
                </div>
                {a.last_sync_error && (
                  <div className="col-span-2 text-red-600 text-[11px] truncate" title={a.last_sync_error}>
                    最近同步异常：{a.last_sync_error}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <PencilSquareIcon className="h-3.5 w-3.5" />
                  {a.is_configured ? '编辑设置' : '填写密码启用'}
                </button>
                <button
                  type="button"
                  disabled={!a.is_configured || testingId === a.id}
                  onClick={() => handleTest(a)}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  <WrenchScrewdriverIcon className="h-3.5 w-3.5" />
                  {testingId === a.id ? '检测中...' : '测连接'}
                </button>
                <button
                  type="button"
                  disabled={!a.is_configured || syncingId === a.id}
                  onClick={() => handleSyncForward(a, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40"
                  title="把该收件箱最新一封邮件立即测试推送到你的 QQ 邮箱"
                >
                  <ArrowPathIcon className={`h-3.5 w-3.5 ${syncingId === a.id ? 'animate-spin' : ''}`} />
                  测试推送到 QQ
                </button>
              </div>
              {accounts.length > 1 && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`确定移除邮箱 ${a.email}？`)) return;
                    await EmailService.deleteAccount(a.id);
                    toast.success('已删除邮箱');
                    onRefresh();
                  }}
                  className="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-red-50"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Forward Audit Logs */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">QQ 自动抄送推送记录（最近 100 条）</h3>
            <p className="text-xs text-gray-500">可随时核对每封发给 sales@ 或 service@ 的邮件是否已成功推送到 836644146@qq.com</p>
          </div>
          <button type="button" onClick={loadLogs} className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
            <ArrowPathIcon className="h-3.5 w-3.5" /> 刷新日志
          </button>
        </div>
        <div className="overflow-x-auto">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">
              暂未产生自动推送记录。填好 <code>sales@kavten.com</code> 与 <code>service@kavten.com</code> 的邮箱密码后，系统每 60 秒自动监听新邮件并区分邮箱推送至 QQ。
            </div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium text-gray-500">时间</th>
                  <th className="px-4 py-2.5 text-left font-medium text-gray-500">接收邮箱</th>
                  <th className="px-4 py-2.5 text-left font-medium text-gray-500">原发件人 / 主题</th>
                  <th className="px-4 py-2.5 text-left font-medium text-gray-500">推送目标</th>
                  <th className="px-4 py-2.5 text-right font-medium text-gray-500">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2 whitespace-nowrap text-gray-500">{new Date(l.created_at).toLocaleString('zh-CN')}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2 py-0.5 font-semibold text-white text-[10px] ${l.account_role === 'service' ? 'bg-blue-600' : 'bg-red-600'}`}>
                        {l.account_email}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <div className="font-medium text-gray-900 truncate max-w-md">{l.subject}</div>
                      <div className="text-gray-500">{l.from_email}</div>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap font-mono text-gray-600">{l.forwarded_to}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-right">
                      <span className={`inline-flex rounded px-2 py-0.5 font-semibold ${l.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : l.status === 'failed' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                        {l.status === 'sent' ? '已推送' : l.status === 'failed' ? '失败' : '已跳过'}
                      </span>
                      {l.error_msg && <div className="text-[10px] text-red-600 max-w-[180px] truncate">{l.error_msg}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Account Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-bold text-gray-900">{editing ? `配置邮箱：${editing.email}` : '添加新邮箱账号'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><XMarkIcon className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4 text-sm">
              {/* Quick Server Presets */}
              <div className="flex flex-wrap gap-1.5">
                <span className="text-xs text-gray-500 self-center mr-1">快捷填充服务器：</span>
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setProvider(p.provider);
                      if (p.imapHost) setImapHost(p.imapHost);
                      setImapPort(String(p.imapPort));
                      if (p.smtpHost) setSmtpHost(p.smtpHost);
                      setSmtpPort(String(p.smtpPort));
                      setSmtpTls(p.tls);
                    }}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">邮箱地址 *</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sales@kavten.com" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">后台显示名称</label>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="销售与订单 (Sales)" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">业务分工角色</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      if (e.target.value === 'sales') setBadgeColor('#dc2626');
                      else if (e.target.value === 'service') setBadgeColor('#2563eb');
                      else setBadgeColor('#0f766e');
                    }}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="sales">销售 / 订单 / 询盘 (Sales - 红色标识)</option>
                    <option value="service">售后 / 客服 / 物流 / 测评 (Service - 蓝色标识)</option>
                    <option value="general">其他通用邮箱 (General - 绿色标识)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">发件人抬头名称 (From Name)</label>
                  <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Kavten Support / Kavten Sales" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              {provider === 'imap_smtp' ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-800">IMAP 收信 & SMTP 发信设置</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-gray-600 mb-1">SMTP 发信服务器</label>
                      <input type="text" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-mono" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">SMTP 端口 / SSL</label>
                      <div className="flex gap-1.5">
                        <input type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} className="w-20 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm" />
                        <select value={smtpTls} onChange={(e) => setSmtpTls(e.target.value)} className="flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs">
                          <option value="ssl">SSL</option>
                          <option value="starttls">STARTTLS</option>
                        </select>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-gray-600 mb-1">IMAP 收信服务器</label>
                      <input type="text" value={imapHost} onChange={(e) => setImapHost(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-mono" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">IMAP 端口</label>
                      <input type="number" value={imapPort} onChange={(e) => setImapPort(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">登录用户名（通常同邮箱）</label>
                      <input type="text" value={smtpUser} onChange={(e) => { setSmtpUser(e.target.value); setImapUser(e.target.value); }} placeholder={email || 'sales@kavten.com'} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-gray-600 mb-1">
                        邮箱密码 / 客户端授权码 {editing?.has_smtp_password ? '（已加密保存，留空表示不修改）' : '*'}
                      </label>
                      <input type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} placeholder={editing?.has_smtp_password ? '••••••••（留空保持原密码）' : '输入邮箱密码或授权码'} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-800">阿里邮箱 Open API 凭据</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">API Endpoint</label>
                      <input type="text" value={aliEndpoint} onChange={(e) => setAliEndpoint(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">Client ID</label>
                      <input type="text" value={aliClientId} onChange={(e) => setAliClientId(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-gray-600 mb-1">Client Secret</label>
                      <input type="password" value={aliSecret} onChange={(e) => setAliSecret(e.target.value)} placeholder={editing?.has_alimail_secret ? '已保存，留空不变' : '输入 AliMail Secret'} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                  </div>
                </div>
              )}

              {/* QQ Auto-Forward Box */}
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer">
                  <input type="checkbox" checked={forwardEnabled} onChange={(e) => setForwardEnabled(e.target.checked)} className="rounded border-amber-400 text-red-600" />
                  自动抄送推送收到的每一封新邮件到我的 QQ 邮箱
                </label>
                {forwardEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-amber-900 mb-1">接收推送邮箱（支持逗号分隔多个）</label>
                      <input type="text" value={forwardTo} onChange={(e) => setForwardTo(e.target.value)} className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs text-amber-900 mb-1">推送标题识别前缀（区分哪个邮箱推送）</label>
                      <input type="text" value={forwardPrefix} onChange={(e) => setForwardPrefix(e.target.value)} placeholder="[Kavten 客服 service@]" className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm" />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">邮件签名（发件/回复时自动附带）</label>
                <textarea rows={3} value={signatureText} onChange={(e) => setSignatureText(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-mono" />
              </div>

              <div className="flex items-center gap-5 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded text-red-600" />
                  启用该邮箱
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="rounded text-red-600" />
                  设为默认系统发件箱
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">取消</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                  {saving ? '保存中...' : '保存邮箱配置'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
