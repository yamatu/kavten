'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  PlusIcon,
  TrashIcon,
  XMarkIcon,
  CheckBadgeIcon,
} from '@heroicons/react/24/outline';
import {
  FinanceService,
  FinanceFundFlow,
  FinanceReimbursementRow,
  FinanceSummary,
  formatCNY,
} from '@/services/finance.service';

interface Props {
  summary: FinanceSummary;
  onRefresh: () => void;
}

const FLOW_TYPE_LABELS: Record<string, { label: string; cls: string }> = {
  investor_inflow: { label: '妈妈/投资人汇入', cls: 'bg-emerald-50 text-emerald-700' },
  owner_capital: { label: '本人启动资金', cls: 'bg-blue-50 text-blue-700' },
  fee: { label: '结汇/提现手续费', cls: 'bg-gray-100 text-gray-700' },
  return_to_investor: { label: '转回给妈妈', cls: 'bg-amber-50 text-amber-800' },
  reimbursement_received: { label: '收到妈妈报销', cls: 'bg-purple-50 text-purple-700' },
};

export default function FinanceSettlementTab({ summary, onRefresh }: Props) {
  const cs = summary.cash_settlement;
  const [flows, setFlows] = useState<FinanceFundFlow[]>([]);
  const [reimbursements, setReimbursements] = useState<FinanceReimbursementRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Fund Flow Modal
  const [flowModal, setFlowModal] = useState(false);
  const [flowDate, setFlowDate] = useState(new Date().toISOString().slice(0, 10));
  const [flowType, setFlowType] = useState('reimbursement_received');
  const [flowParty, setFlowParty] = useState('妈妈');
  const [flowChannel, setFlowChannel] = useState('银行卡/微信转账');
  const [flowAmount, setFlowAmount] = useState('');
  const [flowOrigCurr, setFlowOrigCurr] = useState('CNY');
  const [flowOrigAmt, setFlowOrigAmt] = useState('');
  const [flowFx, setFlowFx] = useState('1');
  const [flowNotes, setFlowNotes] = useState('');
  const [savingFlow, setSavingFlow] = useState(false);

  // Add Reimbursement Modal
  const [rbModal, setRbModal] = useState(false);
  const [rbDate, setRbDate] = useState(new Date().toISOString().slice(0, 10));
  const [rbTitle, setRbTitle] = useState('');
  const [rbAmount, setRbAmount] = useState('');
  const [rbNotes, setRbNotes] = useState('');
  const [savingRb, setSavingRb] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fl, rb] = await Promise.all([
        FinanceService.listFundFlows(),
        FinanceService.listReimbursements(),
      ]);
      setFlows(fl);
      setReimbursements(rb);
    } catch (err: any) {
      toast.error(err?.message || '加载资金结算数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(flowAmount);
    if (Number.isNaN(amt) || amt === 0) {
      toast.error('请输入有效金额');
      return;
    }
    setSavingFlow(true);
    try {
      await FinanceService.createFundFlow({
        flow_date: flowDate,
        flow_type: flowType,
        party: flowParty.trim(),
        channel: flowChannel.trim(),
        amount_cny: amt,
        original_currency: flowOrigCurr,
        original_amount: flowOrigAmt ? Number(flowOrigAmt) : amt,
        fx_rate: Number(flowFx) || 1,
        notes: flowNotes.trim(),
      });
      toast.success('资金流水已入账');
      setFlowModal(false);
      setFlowAmount('');
      setFlowNotes('');
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSavingFlow(false);
    }
  };

  const handleSaveRb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rbTitle.trim()) {
      toast.error('请填写垫付或报销摘要');
      return;
    }
    const amt = Number(rbAmount);
    if (Number.isNaN(amt) || amt === 0) {
      toast.error('请输入有效金额（垫付填正数，收到报销填负数）');
      return;
    }
    setSavingRb(true);
    try {
      await FinanceService.createReimbursement({
        entry_date: rbDate,
        title: rbTitle.trim(),
        amount_cny: amt,
        notes: rbNotes.trim(),
      });
      toast.success('垫付台账已更新');
      setRbModal(false);
      setRbTitle('');
      setRbAmount('');
      setRbNotes('');
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSavingRb(false);
    }
  };

  const isReconciled = Math.abs(Math.abs(cs.settlement_diff_cny) - cs.reimbursement_balance_cny) < 0.05;

  return (
    <div className="space-y-6">
      {/* Live Reconciliation Summary */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-gray-900">资金池 & 投资人（妈妈）实时对账单</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              自动核对资金流入、项目支出、转回金额与垫付台账，随时一键校验账实是否严丝合缝
            </p>
          </div>
          {isReconciled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckBadgeIcon className="h-4 w-4" />
              双账核对一致（差额 ¥0.00）
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              提示：总账结算差额 {formatCNY(Math.abs(cs.settlement_diff_cny))} vs 垫付台账 {formatCNY(cs.reimbursement_balance_cny)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          {/* Card 1: Owner Bank Pool */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">一、本人账户资金池核算</h3>
            <div className="flex justify-between">
              <span className="text-gray-600">妈妈汇款结汇到账</span>
              <span className="font-medium text-gray-900">{formatCNY(cs.investor_inflow_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">本人原有启动资金</span>
              <span className="font-medium text-gray-900">{formatCNY(cs.owner_seed_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">减：银行/微信提现手续费</span>
              <span className="font-medium text-red-600">-{formatCNY(cs.withdrawal_fees_cny)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
              <span className="text-gray-800">实际可用资金总额</span>
              <span className="text-gray-900">{formatCNY(cs.available_funds_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">减：本人经手支付项目总支出</span>
              <span className="font-medium text-gray-900">-{formatCNY(cs.owner_paid_expenses_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">减：已转回给妈妈</span>
              <span className="font-medium text-gray-900">-{formatCNY(cs.returned_to_investor_cny)}</span>
            </div>
            {cs.reimbursement_paid_cny > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">加：已收到妈妈报销回款</span>
                <span className="font-medium text-emerald-700">+{formatCNY(cs.reimbursement_paid_cny)}</span>
              </div>
            )}
            <div className="flex justify-between pt-3 border-t border-slate-300 text-base font-bold">
              <span className="text-slate-900">本人卡上当前可用余额</span>
              <span className="text-emerald-700">{formatCNY(cs.owner_cash_on_hand_cny)}</span>
            </div>
          </div>

          {/* Card 2: Investor Settlement */}
          <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-3">二、投资人（妈妈）往来结算</h3>
            <div className="flex justify-between">
              <span className="text-gray-600">妈妈总投入（汇款 + 直付样品 {formatCNY(cs.investor_direct_pay_cny)}）</span>
              <span className="font-medium text-gray-900">{formatCNY(cs.investor_total_invested_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">减：妈妈应承担项目全额支出（含手续费）</span>
              <span className="font-medium text-gray-900">-{formatCNY(cs.investor_should_bear_cny)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-amber-200/70 font-semibold">
              <span className="text-gray-800">理论应转回妈妈金额</span>
              <span className="text-gray-900">{formatCNY(cs.should_return_to_investor_cny)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">实际已转回妈妈</span>
              <span className="font-medium text-gray-900">{formatCNY(cs.returned_to_investor_cny)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-amber-200/70 font-bold text-base">
              <span className="text-amber-900">妈妈尚欠本人（应收垫付）</span>
              <span className="text-red-700">{formatCNY(cs.reimbursement_balance_cny)}</span>
            </div>
            <div className="flex justify-between pt-1 text-xs text-gray-600">
              <span>结清该笔报销后，本人账户回笼自有本金</span>
              <span className="font-bold text-slate-900 text-sm">{formatCNY(cs.post_settlement_cash_cny)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Two Ledgers: Fund Flows + Reimbursements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Fund Flows */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">资金流水明细 ({flows.length})</h3>
              <p className="text-xs text-gray-500">汇款、结汇、本金、转回与手续费记录</p>
            </div>
            <button
              type="button"
              onClick={() => setFlowModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <PlusIcon className="h-3.5 w-3.5" /> 记流水
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-500">加载中...</div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium text-gray-500">日期 / 类型</th>
                    <th className="px-4 py-2.5 text-left font-medium text-gray-500">渠道与说明</th>
                    <th className="px-4 py-2.5 text-right font-medium text-gray-500">金额 (RMB)</th>
                    <th className="px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {flows.map((f) => {
                    const meta = FLOW_TYPE_LABELS[f.flow_type] || { label: f.flow_type, cls: 'bg-gray-100 text-gray-700' };
                    return (
                      <tr key={f.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-medium text-gray-900">{f.flow_date}</div>
                          <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium mt-0.5 ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-gray-800">{f.channel}</div>
                          <div className="text-gray-500">{f.notes || f.party}</div>
                          {f.original_currency !== 'CNY' && f.original_amount > 0 && (
                            <div className="text-[11px] text-slate-500">
                              原币 {f.original_currency} {f.original_amount} × {f.fx_rate}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap font-bold text-gray-900">
                          {formatCNY(f.amount_cny)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            onClick={async () => {
                              if (!window.confirm(`删除流水「${f.channel}」？`)) return;
                              await FinanceService.deleteFundFlow(f.id);
                              toast.success('已删除');
                              load();
                              onRefresh();
                            }}
                            className="p-1 text-gray-400 hover:text-red-600"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Reimbursements (应收妈妈垫付台账) */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">应收妈妈垫付台账 ({reimbursements.length})</h3>
              <p className="text-xs text-gray-500">垫付记正数，收到妈妈报销/转账填负数自动冲减余额</p>
            </div>
            <button
              type="button"
              onClick={() => setRbModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <PlusIcon className="h-3.5 w-3.5" /> 记垫付 / 冲报销
            </button>
          </div>
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-500">加载中...</div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium text-gray-500">日期</th>
                    <th className="px-4 py-2.5 text-left font-medium text-gray-500">事项</th>
                    <th className="px-4 py-2.5 text-right font-medium text-gray-500">本次变动</th>
                    <th className="px-4 py-2.5 text-right font-medium text-gray-500">累计应收</th>
                    <th className="px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reimbursements.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2 whitespace-nowrap text-gray-600">{r.entry_date}</td>
                      <td className="px-4 py-2">
                        <div className="font-medium text-gray-900">{r.title}</div>
                        {r.notes && <div className="text-[11px] text-gray-500">{r.notes}</div>}
                      </td>
                      <td className={`px-4 py-2 text-right whitespace-nowrap font-semibold ${r.amount_cny < 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {r.amount_cny > 0 ? `+${formatCNY(r.amount_cny)}` : formatCNY(r.amount_cny)}
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap font-bold text-gray-900">
                        {formatCNY(r.running_balance_cny)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={async () => {
                            if (!window.confirm(`删除垫付记录「${r.title}」？`)) return;
                            await FinanceService.deleteReimbursement(r.id);
                            toast.success('已删除');
                            load();
                            onRefresh();
                          }}
                          className="p-1 text-gray-400 hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Add Fund Flow Modal */}
      {flowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">新增资金流水</h3>
              <button onClick={() => setFlowModal(false)} className="text-gray-400 hover:text-gray-600"><XMarkIcon className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveFlow} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">日期</label>
                  <input type="date" value={flowDate} onChange={(e) => setFlowDate(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">流水类型</label>
                  <select value={flowType} onChange={(e) => setFlowType(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="reimbursement_received">收到妈妈报销回款</option>
                    <option value="investor_inflow">妈妈/投资人新汇款</option>
                    <option value="return_to_investor">转回资金给妈妈</option>
                    <option value="owner_capital">本人追加自有资金</option>
                    <option value="fee">银行/微信手续费</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">对手方</label>
                  <input type="text" value={flowParty} onChange={(e) => setFlowParty(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">渠道</label>
                  <input type="text" value={flowChannel} onChange={(e) => setFlowChannel(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">人民币金额 (¥) *</label>
                  <input type="number" step="0.01" value={flowAmount} onChange={(e) => setFlowAmount(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">原币种</label>
                  <select value={flowOrigCurr} onChange={(e) => setFlowOrigCurr(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="CNY">CNY</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">汇率</label>
                  <input type="number" step="0.0001" value={flowFx} onChange={(e) => setFlowFx(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>
              {flowOrigCurr === 'USD' && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">原美金金额 ($)</label>
                  <input type="number" step="0.01" value={flowOrigAmt} onChange={(e) => setFlowOrigAmt(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">备注</label>
                <input type="text" value={flowNotes} onChange={(e) => setFlowNotes(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setFlowModal(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">取消</button>
                <button type="submit" disabled={savingFlow} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">{savingFlow ? '保存中...' : '确认入账'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Reimbursement Modal */}
      {rbModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">记录垫付或报销冲减</h3>
              <button onClick={() => setRbModal(false)} className="text-gray-400 hover:text-gray-600"><XMarkIcon className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveRb} className="p-6 space-y-4">
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                <strong>填写说明：</strong>本人新增垫付请填<strong>正数</strong>（例如 <code>188.5</code>）；收到妈妈转账报销请填<strong>负数</strong>（例如 <code>-6250.12</code>），余额自动归零或冲减。
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">日期</label>
                <input type="date" value={rbDate} onChange={(e) => setRbDate(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">事项摘要 *</label>
                <input type="text" value={rbTitle} onChange={(e) => setRbTitle(e.target.value)} placeholder="例：收到妈妈结清垫付款 / 新垫付包装纸箱" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">变动金额 (¥，正数=垫付，负数=收到报销) *</label>
                <input type="number" step="0.01" value={rbAmount} onChange={(e) => setRbAmount(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">备注</label>
                <input type="text" value={rbNotes} onChange={(e) => setRbNotes(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setRbModal(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">取消</button>
                <button type="submit" disabled={savingRb} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white">{savingRb ? '保存中...' : '确认写入'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
