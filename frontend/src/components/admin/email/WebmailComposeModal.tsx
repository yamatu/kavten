'use client';

import { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import {
  XMarkIcon,
  PaperAirplaneIcon,
  PaperClipIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { EmailService, type EmailAccountView } from '@/services/email.service';

export interface ComposePreset {
  accountId?: number;
  to?: string;
  cc?: string;
  subject?: string;
  text?: string;
  inReplyTo?: string;
  references?: string;
  modeLabel?: string;
}

interface Props {
  open: boolean;
  accounts: EmailAccountView[];
  preset?: ComposePreset | null;
  onClose: () => void;
  onSent: () => void;
}

const CANNED_REPLIES = [
  {
    label: '排单确认（Sales）',
    role: 'sales',
    text: `Hi there,\n\nThank you for your order with Kavten Model Engines! We have received your order and queued it for our workshop bench inspection and protective foam packing. As soon as bench inspection is complete and your parcel is handed to the carrier, we will email your live tracking number.\n\nIf you have any questions about your order, feel free to reply directly to this email.`,
  },
  {
    label: '发货跟进（Service）',
    role: 'service',
    text: `Hi there,\n\nGood news — your Kavten parcel has been dispatched! You can track live scans anytime at https://kavten.com/track-order using your order number or tracking number.\n\nBefore your first start-up, feel free to download the full PDF assembly & operating manual from https://kavten.com/manuals. Let us know if you need any fuel mix or needle tuning tips!`,
  },
  {
    label: '技术支持 / 说明书（Service）',
    role: 'service',
    text: `Hi there,\n\nThanks for reaching out to Kavten Technical Support. You can browse and download our full PDF manuals, wiring diagrams, and parts breakdowns here:\nhttps://kavten.com/manuals\n\nCould you share your engine model, fuel/battery setup, and a short photo or video of the issue? Our workshop team will help troubleshoot right away.`,
  },
  {
    label: '批发 / 询盘报价（Sales）',
    role: 'sales',
    text: `Hi there,\n\nThank you for contacting Kavten Sales! We supply genuine TOYAN, TECHING, CISON, ENJOMOR, and RETROL model engines with tracked worldwide shipping.\n\nPlease let us know the model SKU(s), quantities, and destination country so we can send a formal quote and lead time right away.`,
  },
];

export default function WebmailComposeModal({ open, accounts, preset, onClose, onSent }: Props) {
  const configuredAccounts = accounts.filter((a) => a.is_configured);
  const selectableAccounts = configuredAccounts.length > 0 ? configuredAccounts : accounts;

  const [accountId, setAccountId] = useState<number>(0);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [appendSignature, setAppendSignature] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultAcct =
      (preset?.accountId && selectableAccounts.find((a) => a.id === preset.accountId)) ||
      selectableAccounts.find((a) => a.is_default) ||
      selectableAccounts[0];
    setAccountId(defaultAcct?.id || 0);
    setTo(preset?.to || '');
    setCc(preset?.cc || '');
    setBcc('');
    setShowCcBcc(Boolean(preset?.cc));
    setSubject(preset?.subject || '');
    setBody(preset?.text || '');
    setAppendSignature(true);
    setFiles([]);
  }, [open, preset, accounts]);

  if (!open) return null;

  const currentAccount = accounts.find((a) => a.id === accountId);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId) {
      toast.error('请先选择发件邮箱');
      return;
    }
    if (!to.trim()) {
      toast.error('请填写收件人邮箱');
      return;
    }
    if (!subject.trim()) {
      toast.error('请填写邮件主题');
      return;
    }
    setSending(true);
    try {
      const escapedHtml = body
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>');
      await EmailService.webmailSend({
        account_id: accountId,
        to: to.trim(),
        cc: cc.trim() || undefined,
        bcc: bcc.trim() || undefined,
        subject: subject.trim(),
        text: body,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#111827">${escapedHtml}</div>`,
        in_reply_to: preset?.inReplyTo,
        references: preset?.references,
        append_signature: appendSignature,
        files,
      });
      toast.success(`已通过 ${currentAccount?.email || '选定邮箱'} 发送成功！`);
      onSent();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || '发送失败，请检查该邮箱 SMTP 密码是否正确');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <PaperAirplaneIcon className="h-5 w-5 text-red-400" />
            <h3 className="text-sm font-semibold">{preset?.modeLabel || '写新邮件'}</h3>
            {currentAccount && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                style={{ backgroundColor: currentAccount.badge_color || '#dc2626' }}
              >
                发件人: {currentAccount.email}
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {/* Sender Account Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="w-16 text-xs font-semibold text-gray-500 shrink-0">发件邮箱</label>
            <div className="flex-1 flex flex-wrap gap-2">
              {selectableAccounts.map((acct) => {
                const selected = acct.id === accountId;
                return (
                  <button
                    key={acct.id}
                    type="button"
                    onClick={() => setAccountId(acct.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: acct.badge_color || '#dc2626' }}
                    />
                    <span>{acct.email}</span>
                    {!acct.is_configured && <span className="text-[10px] text-amber-400">(未填密码)</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* To */}
          <div className="flex items-center gap-2">
            <label className="w-16 text-xs font-semibold text-gray-500 shrink-0">收件人 *</label>
            <input
              type="text"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="多个收件人用逗号隔开，如 customer@gmail.com"
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              required
            />
            <button
              type="button"
              onClick={() => setShowCcBcc((v) => !v)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2 py-1"
            >
              {showCcBcc ? '隐藏抄送' : '抄送 / 密送'}
            </button>
          </div>

          {showCcBcc && (
            <>
              <div className="flex items-center gap-2">
                <label className="w-16 text-xs font-semibold text-gray-500 shrink-0">抄送 CC</label>
                <input
                  type="text"
                  value={cc}
                  onChange={(e) => setCc(e.target.value)}
                  placeholder="选填，多个用逗号隔开"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="w-16 text-xs font-semibold text-gray-500 shrink-0">密送 BCC</label>
                <input
                  type="text"
                  value={bcc}
                  onChange={(e) => setBcc(e.target.value)}
                  placeholder="选填"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {/* Subject */}
          <div className="flex items-center gap-2">
            <label className="w-16 text-xs font-semibold text-gray-500 shrink-0">主题 *</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="输入邮件主题..."
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium focus:border-slate-500 focus:outline-none"
              required
            />
          </div>

          {/* Canned quick reply pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 mr-1">
              <SparklesIcon className="h-3.5 w-3.5 text-amber-500" />
              快捷英文模板：
            </span>
            {CANNED_REPLIES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setBody((prev) => (prev.trim() ? `${tpl.text}\n\n${prev}` : tpl.text));
                  const matchingAcct = selectableAccounts.find((a) => a.role === tpl.role);
                  if (matchingAcct) setAccountId(matchingAcct.id);
                }}
                className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-700 hover:bg-slate-100"
              >
                + {tpl.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <textarea
            rows={11}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="输入正文内容..."
            className="w-full rounded-xl border border-gray-300 p-3.5 text-sm leading-relaxed focus:border-slate-500 focus:outline-none"
          />

          {/* Attachments & Signature Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer">
                <PaperClipIcon className="h-4 w-4" />
                添加附件 (≤15MB)
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    setFiles((prev) => [...prev, ...picked]);
                    e.target.value = '';
                  }}
                />
              </label>
              {files.map((f, idx) => (
                <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                  <span className="max-w-[140px] truncate">{f.name}</span>
                  <button type="button" onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))} className="text-gray-400 hover:text-red-600">
                    ×
                  </button>
                </span>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={appendSignature}
                onChange={(e) => setAppendSignature(e.target.checked)}
                className="rounded border-gray-300 text-red-600"
              />
              自动附加该邮箱落款签名
            </label>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              取消
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <PaperAirplaneIcon className="h-4 w-4" />
              {sending ? '发送中...' : '立即发送'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
