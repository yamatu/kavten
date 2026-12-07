'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  XMarkIcon,
  TruckIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  PaperAirplaneIcon,
  SparklesIcon,
  ArrowTopRightOnSquareIcon,
  BanknotesIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline';
import { Order } from '@/types';
import { OrderService } from '@/services';
import { ReviewService, type AdminReviewInviteDispatchResult } from '@/services/review.service';
import { formatCurrency } from '@/lib/utils';

interface Props {
  order: Order | null;
  onClose: () => void;
  onUpdated: () => void;
}

const STAGES = [
  { key: 'pending', label: '待付款', short: '1. 待付' },
  { key: 'confirmed', label: '已确认排单', short: '2. 排单' },
  { key: 'processing', label: '质检打包中', short: '3. 质检打包' },
  { key: 'shipped', label: '已发货', short: '4. 已发货' },
  { key: 'delivered', label: '已送达', short: '5. 已送达' },
];

const CARRIER_PRESETS = [
  { name: 'YunExpress', label: '云途 YunExpress' },
  { name: '4PX', label: '递四方 4PX' },
  { name: 'DHL', label: 'DHL' },
  { name: 'FedEx', label: 'FedEx' },
  { name: 'UPS', label: 'UPS' },
  { name: 'Yanwen', label: '燕文 Yanwen' },
  { name: 'SF Express', label: '顺丰国际 SF' },
  { name: 'EMS', label: 'EMS' },
];

export function formatShippingCopyText(order: Order): string {
  const itemsStr = (order.items || [])
    .map((it) => `- ${it.product?.sku || `PID#${it.product_id}`} | ${it.product?.name || 'Item'} ×${it.quantity}`)
    .join('\n');
  return [
    `Order: ${order.order_number}`,
    `Recipient: ${order.customer_name || '-'}`,
    `Phone: ${order.customer_phone || '-'}`,
    `Email: ${order.customer_email || '-'}`,
    `Address: ${order.shipping_address || '-'}${order.shipping_country ? ` (${order.shipping_country})` : ''}`,
    itemsStr ? `Items:\n${itemsStr}` : '',
    order.notes ? `Notes: ${order.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export default function OrderDispatchDrawer({ order, onClose, onUpdated }: Props) {
  const [status, setStatus] = useState('confirmed');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [actualShipCny, setActualShipCny] = useState('');
  const [costNotes, setCostNotes] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [saving, setSaving] = useState(false);

  const [inviting, setInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState<AdminReviewInviteDispatchResult | null>(null);

  useEffect(() => {
    if (!order) return;
    setStatus(order.status || 'pending');
    setPaymentStatus(order.payment_status || 'pending');
    setCarrier(order.shipping_carrier || '');
    setTracking(order.tracking_number || '');
    setActualShipCny(
      order.actual_shipping_cost_cny && order.actual_shipping_cost_cny > 0
        ? String(order.actual_shipping_cost_cny)
        : ''
    );
    setCostNotes(order.cost_notes || '');
    setStatusNote('');
    setNotifyCustomer(true);
    setInviteResult(null);
  }, [order]);

  if (!order) return null;

  const currentStageIdx = STAGES.findIndex((s) => s.key === status);

  const handleSave = async (overrideStatus?: string) => {
    const targetStatus = overrideStatus || status;
    if (targetStatus === 'shipped' && !tracking.trim()) {
      const ok = window.confirm('当前尚未填写物流单号，仍要标记为「已发货」吗？建议先填入运单号再发发货通知邮件。');
      if (!ok) return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        status: targetStatus,
        payment_status: paymentStatus,
        shipping_carrier: carrier.trim(),
        tracking_number: tracking.trim(),
        notify_customer: notifyCustomer,
        notify_shipped: notifyCustomer && targetStatus === 'shipped',
        status_note: statusNote.trim(),
      };
      if (actualShipCny.trim() !== '') {
        const num = Number(actualShipCny);
        if (!Number.isNaN(num) && num >= 0) {
          payload.actual_shipping_cost_cny = num;
        }
      }
      if (costNotes.trim() !== '') {
        payload.cost_notes = costNotes.trim();
      }

      const res = await OrderService.updateOrderWithFeedback(order.id, payload);
      const emailInfo = res.email_notification;
      if (emailInfo?.attempted && emailInfo?.sent) {
        toast.success(`订单已更新为「${targetStatus}」，并已自动发邮件通知 ${order.customer_email}！`);
      } else if (emailInfo?.attempted && emailInfo?.error) {
        toast.success(`订单状态已保存！（邮件未发送：${emailInfo.error}）`, { duration: 5000 });
      } else {
        toast.success('订单排单与物流信息已保存！');
      }
      onUpdated();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || '更新订单失败');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(formatShippingCopyText(order));
      toast.success('已复制货代打单地址与 SKU 清单！');
    } catch {
      toast.error('复制失败');
    }
  };

  const handleSendReviewInvite = async () => {
    setInviting(true);
    try {
      const res = await ReviewService.adminSendOrderInvite(order.id);
      setInviteResult(res);
      if (res.email_sent) {
        toast.success(`已向 ${order.customer_email} 发送买家测评邀请邮件！`);
      } else {
        toast.success(`已生成免登录测评链接（邮件提示：${res.email_error || '未开启发信，可复制链接发送'}）`, { duration: 5000 });
      }
      onUpdated();
    } catch (err: any) {
      toast.error(err?.message || '发送测评邀请失败');
    } finally {
      setInviting(false);
    }
  };

  const previewTrackUrl = tracking.trim()
    ? carrier.toLowerCase().includes('dhl')
      ? `https://www.dhl.com/en/express/tracking.html?AWB=${encodeURIComponent(tracking.trim())}`
      : carrier.toLowerCase().includes('fedex')
      ? `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(tracking.trim())}`
      : carrier.toLowerCase().includes('ups')
      ? `https://www.ups.com/track?tracknum=${encodeURIComponent(tracking.trim())}`
      : `https://t.17track.net/en#nums=${encodeURIComponent(tracking.trim())}`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <TruckIcon className="h-5 w-5 text-red-400" />
              <h2 className="text-base font-bold">排单 & 发货处理台 #{order.order_number}</h2>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {order.customer_name || '-'} · {order.customer_email} · {formatCurrency(order.total_amount || 0)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Address & SKU Summary + 1-Click Copy for Freight Forwarder */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">收货地址 & 商品清单</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <ClipboardDocumentIcon className="h-3.5 w-3.5" />
                  一键复制货代打单信息
                </button>
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  完整详情 →
                </Link>
              </div>
            </div>
            <div className="text-xs text-slate-700 leading-relaxed">
              <div><strong>收件人：</strong>{order.customer_name} &nbsp;·&nbsp; <strong>电话：</strong>{order.customer_phone || '-'}</div>
              <div><strong>地址：</strong>{order.shipping_address}{order.shipping_country ? ` (${order.shipping_country})` : ''}</div>
              {order.notes && <div className="text-amber-800 mt-1"><strong>客户备注：</strong>{order.notes}</div>}
            </div>
            {order.items && order.items.length > 0 && (
              <div className="pt-2 border-t border-slate-200/80 space-y-1">
                {order.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-800 truncate pr-2">
                      <span className="font-mono text-[11px] text-slate-500 mr-1.5">{it.product?.sku || `#${it.product_id}`}</span>
                      {it.product?.name || `Product #${it.product_id}`}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0">×{it.quantity}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive 5-Stage Fulfillment Pipeline */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">一、点选当前排单 / 履约进度</label>
              <button
                type="button"
                onClick={() => setStatus('cancelled')}
                className={`text-xs px-2 py-0.5 rounded ${status === 'cancelled' ? 'bg-red-600 text-white font-semibold' : 'text-gray-400 hover:text-red-600'}`}
              >
                {status === 'cancelled' ? '已选：取消订单' : '取消订单'}
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {STAGES.map((st, idx) => {
                const active = status === st.key;
                const passed = currentStageIdx >= 0 && idx < currentStageIdx;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatus(st.key)}
                    className={`rounded-xl border px-2 py-2.5 text-center transition-all ${
                      active
                        ? 'border-red-600 bg-red-600 text-white shadow-sm'
                        : passed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <div className="text-xs font-bold">{st.short}</div>
                  </button>
                );
              })}
            </div>

            {/* Payment status compact row */}
            <div className="mt-3 flex items-center justify-between rounded-lg bg-gray-50 px-3.5 py-2 border border-gray-200 text-xs">
              <span className="font-medium text-gray-600">付款状态</span>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                className="rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold"
              >
                <option value="pending">待付款 (pending)</option>
                <option value="paid">已付款 (paid)</option>
                <option value="failed">支付失败 (failed)</option>
                <option value="partially_refunded">部分退款</option>
                <option value="refunded">已全额退款</option>
              </select>
            </div>
          </div>

          {/* Carrier Quick-Pick + Tracking Number */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">二、国际物流承运商 & 运单号</label>
            <div className="flex flex-wrap gap-1.5">
              {CARRIER_PRESETS.map((c) => {
                const selected = carrier.toLowerCase() === c.name.toLowerCase();
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setCarrier(c.name)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">承运商名称</label>
                <input
                  type="text"
                  value={carrier}
                  onChange={(e) => setCarrier(e.target.value)}
                  placeholder="选择上方快捷标签或手动输入"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">国际运单号 (Tracking #)</label>
                <input
                  type="text"
                  value={tracking}
                  onChange={(e) => {
                    setTracking(e.target.value);
                    if (e.target.value.trim() && (status === 'pending' || status === 'confirmed' || status === 'processing')) {
                      setStatus('shipped');
                    }
                  }}
                  placeholder="粘贴单号后自动切到「已发货」"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono font-semibold"
                />
              </div>
            </div>

            {previewTrackUrl && (
              <div className="flex items-center justify-between rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900">
                <span>运单链接预览已生成（将自动嵌入客户的发货邮件按钮中）</span>
                <a href={previewTrackUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold underline">
                  测试打开 <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Integrated Finance Actual Shipping Cost (RMB) */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <BanknotesIcon className="h-4 w-4" />
              三、实付货代运费（自动同步进「财务中心」利润表）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-emerald-900 mb-1">实付国际运费 (RMB ¥)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={actualShipCny}
                  onChange={(e) => setActualShipCny(e.target.value)}
                  placeholder="例：185.00"
                  className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs text-emerald-900 mb-1">货代渠道/重量备注（选填）</label>
                <input
                  type="text"
                  value={costNotes}
                  onChange={(e) => setCostNotes(e.target.value)}
                  placeholder="例：云途带电专线 2.3kg"
                  className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Customer Email Progress Notification (DEFAULT ON) */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyCustomer}
                onChange={(e) => setNotifyCustomer(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-red-600"
              />
              <div className="text-xs text-amber-950">
                <strong className="text-sm">自动给客户发送进度跟进邮件（默认开启）</strong>
                <p className="mt-0.5 text-amber-900/80">
                  将使用 <code>service@kavten.com</code> 发送精美的品牌进度卡片邮件至 <strong>{order.customer_email}</strong>（含 5 步进度条、单号按钮与关联 PDF 说明书下载链接）。
                </p>
              </div>
            </label>
            {notifyCustomer && (
              <div>
                <label className="block text-xs font-medium text-amber-900 mb-1">附带车间留言给客户（选填，英文更佳）</label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="例：Passed bench inspection & packed with extra foam protection!"
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            )}

            {/* Email sent history pills */}
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${order.customer_paid_email_sent_at ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-gray-500 border border-gray-200'}`}>
                <EnvelopeIcon className="h-3 w-3" />
                {order.customer_paid_email_sent_at ? '✓ 付款确认邮件已发' : '付款确认邮件未发'}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${order.shipped_email_sent_at ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-gray-500 border border-gray-200'}`}>
                <TruckIcon className="h-3 w-3" />
                {order.shipped_email_sent_at ? '✓ 发货邮件已发' : '发货邮件未发'}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${order.review_invite_sent_at ? 'bg-purple-100 text-purple-800' : 'bg-white text-gray-500 border border-gray-200'}`}>
                <SparklesIcon className="h-3 w-3" />
                {order.review_invite_sent_at ? '✓ 测评邀请已发' : '测评邀请未发'}
              </span>
            </div>
          </div>

          {/* 1-Click Verified Buyer Review Invite */}
          <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-purple-900">邀请客户写认证买家测评（无需登录，一键直达）</h4>
                <p className="text-[11px] text-purple-800/80 mt-0.5">
                  已付款或已发货的订单可随时发送专属 60 天有效测评链接至 {order.customer_email}
                </p>
              </div>
              <button
                type="button"
                disabled={inviting}
                onClick={handleSendReviewInvite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                <SparklesIcon className="h-4 w-4" />
                {inviting ? '发送中...' : '发送测评邀请邮件'}
              </button>
            </div>
            {inviteResult && (
              <div className="rounded-lg bg-white border border-purple-200 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-900">
                    {inviteResult.email_sent ? '✓ 邀请邮件已成功发送！' : `已生成专属链接（${inviteResult.email_error || '未开启发信'}）`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteResult.invite_url);
                      toast.success('已复制专属测评链接！');
                    }}
                    className="text-purple-700 font-bold hover:underline"
                  >
                    复制链接
                  </button>
                </div>
                <div className="font-mono text-[11px] text-gray-600 break-all bg-gray-50 p-2 rounded">
                  {inviteResult.invite_url}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Save Buttons */}
        <div className="border-t border-gray-200 bg-gray-50 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            关闭
          </button>
          <div className="flex items-center gap-2">
            {status !== 'shipped' && tracking.trim() && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('shipped')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircleIcon className="h-4 w-4" />
                保存并标记已发货
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <PaperAirplaneIcon className="h-4 w-4" />
              {saving ? '保存中...' : notifyCustomer ? '保存进度并通知客户' : '仅保存进度'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
