'use client';

import { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import {
  LockClosedIcon,
  LockOpenIcon,
  CheckCircleIcon,
  ArrowTrendingUpIcon,
  CalculatorIcon,
} from '@heroicons/react/24/outline';
import {
  FinanceService,
  FinanceSummary,
  formatCNY,
  formatUSD,
} from '@/services/finance.service';

interface Props {
  summary: FinanceSummary;
  onRefresh: () => void;
}

export default function FinanceOverviewTab({ summary, onRefresh }: Props) {
  const { settings, startup_overview: ov, profit_and_loss: pnl, breakeven: be, cash_settlement: cs } = summary;

  const [rate, setRate] = useState(String(settings.usd_to_cny_rate));
  const [marginPct, setMarginPct] = useState(String(Math.round(settings.target_gross_margin * 10000) / 100));
  const [feeRatePct, setFeeRatePct] = useState(String(Math.round(settings.default_payment_fee_rate * 10000) / 100));
  const [feeFixed, setFeeFixed] = useState(String(settings.default_payment_fee_fixed_usd));
  const [monthlyRent, setMonthlyRent] = useState(String(settings.monthly_rent_cny));
  const [rentMonths, setRentMonths] = useState(String(settings.rent_months));
  const [agencyFee, setAgencyFee] = useState(String(settings.rent_agency_fee_cny));
  const [amortMonths, setAmortMonths] = useState(String(settings.amortization_months));
  const [savingSettings, setSavingSettings] = useState(false);
  const [locking, setLocking] = useState(false);

  useEffect(() => {
    setRate(String(settings.usd_to_cny_rate));
    setMarginPct(String(Math.round(settings.target_gross_margin * 10000) / 100));
    setFeeRatePct(String(Math.round(settings.default_payment_fee_rate * 10000) / 100));
    setFeeFixed(String(settings.default_payment_fee_fixed_usd));
    setMonthlyRent(String(settings.monthly_rent_cny));
    setRentMonths(String(settings.rent_months));
    setAgencyFee(String(settings.rent_agency_fee_cny));
    setAmortMonths(String(settings.amortization_months));
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await FinanceService.updateSettings({
        usd_to_cny_rate: Number(rate) || 6.6642,
        target_gross_margin: (Number(marginPct) || 28) / 100,
        default_payment_fee_rate: (Number(feeRatePct) || 4.4) / 100,
        default_payment_fee_fixed_usd: Number(feeFixed) || 0.3,
        monthly_rent_cny: Number(monthlyRent) || 1400,
        rent_months: Number(rentMonths) || 6,
        rent_agency_fee_cny: Number(agencyFee) || 595,
        amortization_months: Number(amortMonths) || 12,
      });
      toast.success('财务核算参数已保存并重算');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTogglePhase = async () => {
    const willLock = settings.phase === 'startup';
    const msg = willLock
      ? '确认封存「前期启动阶段」并切入「正式经营期」？\n封存后历史启动明细保留不变，新录入的支出将默认归入「正式经营」并计入经营净利润；后续可随时解锁恢复。'
      : '确认重新开放「前期启动阶段」？\n新录入的支出将默认计入前期启动成本。';
    if (!window.confirm(msg)) return;
    setLocking(true);
    try {
      await FinanceService.toggleStartupLock(willLock);
      toast.success(willLock ? '已封存启动期，进入正式经营阶段' : '已切换回启动期核算模式');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '切换失败');
    } finally {
      setLocking(false);
    }
  };

  const progressPct = Math.min(100, Math.max(0, be.recovery_progress_pct));
  const consumedPct = ov.total_investment_cny > 0 ? Math.round((ov.consumed_cost_cny / ov.total_investment_cny) * 1000) / 10 : 0;
  const recoverablePct = Math.round((100 - consumedPct) * 10) / 10;

  return (
    <div className="space-y-6">
      {/* Break-Even Progress + Phase Switcher */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ArrowTrendingUpIcon className="h-5 w-5 text-red-600" />
                <h2 className="text-base font-semibold text-gray-900">前期投入回本进度 & 盈亏平衡测算</h2>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                按当前设定毛利率 <strong>{(be.assumed_gross_margin * 100).toFixed(1)}%</strong>、汇率 <strong>{settings.usd_to_cny_rate}</strong> 实时测算，后续每成交一笔订单自动推进回本进度
              </p>
            </div>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              回本进度 {progressPct.toFixed(1)}%
            </span>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-gray-600 mb-1.5">
              <span>已靠订单毛利收回：<strong>{formatCNY(be.recovered_gross_profit_cny)}</strong></span>
              <span>启动总投入目标：<strong>{formatCNY(ov.total_investment_cny)}</strong></span>
            </div>
            <div className="h-3 w-full rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-600 to-amber-500 transition-all duration-500"
                style={{ width: `${Math.max(progressPct, progressPct > 0 ? 2 : 0)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap justify-between text-xs text-gray-500 gap-2">
              <span>尚需收回毛利：<strong className="text-gray-900">{formatCNY(be.remaining_to_recover_cny)}</strong></span>
              <span>剩余所需销售额：<strong className="text-red-700">{formatCNY(be.remaining_sales_needed_cny)}</strong>（约 {formatUSD(be.remaining_sales_needed_cny / settings.usd_to_cny_rate)}）</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-gray-100">
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="text-xs text-gray-500">覆盖全部投入所需总额</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{formatCNY(be.sales_needed_full_recovery_cny)}</p>
              <p className="text-xs text-gray-500">≈ {formatUSD(be.sales_needed_full_recovery_usd)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="text-xs text-gray-500">{settings.amortization_months} 个月回本 · 月均需售</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{formatCNY(be.monthly_sales_12m_cny)}</p>
              <p className="text-xs text-gray-500">≈ {formatUSD(be.monthly_sales_12m_usd)} / 月</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="text-xs text-gray-500">仅覆盖月租摊销（{formatCNY(ov.monthly_housing_cost_cny)}/月）</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{formatCNY(be.monthly_sales_cover_housing_cny)}</p>
              <p className="text-xs text-gray-500">≈ {formatUSD(be.monthly_sales_cover_housing_usd)} / 月</p>
            </div>
          </div>
        </div>

        {/* Phase Control & Snapshot */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">当前账期阶段控制</h3>
              {settings.phase === 'startup' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  <LockOpenIcon className="h-3.5 w-3.5" />
                  前期启动核算中
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <LockClosedIcon className="h-3.5 w-3.5" />
                  正式经营期
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">
              {settings.phase === 'startup'
                ? '现在处于前期启动阶段：你可以持续往「前期与运营支出」与「样品存货」继续追加开支，所有数字自动汇总进启动总投入。等你准备正式开始卖货核算经营净利润时，点下方封存即可无缝切入。'
                : `启动期已封存${settings.startup_locked_at ? `（${new Date(settings.startup_locked_at).toLocaleDateString('zh-CN')}）` : ''}：后续新记支出默认归入「正式经营期」扣减经营净利润，历史启动账目完整保留。`}
            </p>

            <div className="mt-4 space-y-2 rounded-lg bg-gray-50 p-3.5 text-xs border border-gray-100">
              <div className="flex justify-between">
                <span className="text-gray-500">前期真实成本（不含可退押金）</span>
                <span className="font-semibold text-gray-900">{formatCNY(ov.cost_basis_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">其中：可退房租押金</span>
                <span className="font-medium text-gray-700">{formatCNY(ov.deposit_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">与妈妈结算：应收垫付</span>
                <span className="font-semibold text-amber-700">{formatCNY(cs.reimbursement_balance_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">本人卡上当前可用余额</span>
                <span className="font-semibold text-emerald-700">{formatCNY(cs.owner_cash_on_hand_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">报销结清后本人资金回笼</span>
                <span className="font-semibold text-gray-900">{formatCNY(cs.post_settlement_cash_cny)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTogglePhase}
            disabled={locking}
            className={`mt-5 w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
              settings.phase === 'startup'
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
            } disabled:opacity-50`}
          >
            {settings.phase === 'startup' ? (
              <>
                <LockClosedIcon className="h-4 w-4" />
                {locking ? '处理中...' : '封存启动期 → 切入正式经营'}
              </>
            ) : (
              <>
                <LockOpenIcon className="h-4 w-4" />
                {locking ? '处理中...' : '重新开放启动期继续追加'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category Breakdown + Asset Structure */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900">前期投入结构拆解</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                样品存货 {ov.sample_count} 批（{formatCNY(ov.sample_inventory_cny)}）+ 办公工具物资 {ov.office_materials_count} 项（{formatCNY(ov.office_materials_cny)}）+ 房租水电押金
              </p>
            </div>
            <span className="text-sm font-bold text-gray-900">{formatCNY(ov.total_investment_cny)}</span>
          </div>

          <div className="space-y-3">
            {ov.category_breakdown.map((cat) => {
              const pct = Math.min(100, Math.max(0, cat.ratio));
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800">{cat.category}</span>
                      <span className="text-gray-400">{cat.count} 项</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-gray-900">{formatCNY(cat.amount_cny)}</span>
                      <span className="w-12 text-right text-gray-500">{pct.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cat.category === '样品存货'
                          ? 'bg-red-600'
                          : cat.category === '房租' || cat.category === '押金'
                          ? 'bg-slate-700'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.max(pct, pct > 0 ? 1.5 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Asset Quality + Operating P&L Snapshot */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-900">资产健康度（已消耗 vs 可变现）</h3>
            <div className="mt-4 h-3 w-full rounded-full overflow-hidden flex bg-gray-100">
              <div className="bg-amber-500 h-full" style={{ width: `${consumedPct}%` }} title={`已消耗成本 ${consumedPct}%`} />
              <div className="bg-emerald-600 h-full" style={{ width: `${recoverablePct}%` }} title={`可变现/留存资产 ${recoverablePct}%`} />
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-gray-600">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                  可变现/留存资产（样品+耐用工具+押金）
                </span>
                <span className="font-semibold text-emerald-700">
                  {formatCNY(ov.recoverable_assets_cny)} ({recoverablePct}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-gray-600">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  已消耗沉没成本（房租+中介+水电+耗材）
                </span>
                <span className="font-semibold text-amber-700">
                  {formatCNY(ov.consumed_cost_cny)} ({consumedPct}%)
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-900">商城利润口径汇总</h3>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">已付款订单数 / 待付款</span>
                <span className="font-medium text-gray-900">{pnl.paid_order_count} 单 / {pnl.pending_order_count} 单</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">净营业额（含样品售出）</span>
                <span className="font-semibold text-gray-900">{formatCNY(pnl.net_revenue_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">商品采购成本 (COGS)</span>
                <span className="font-medium text-gray-800">-{formatCNY(pnl.cogs_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">实际国际运费 + 额外包装</span>
                <span className="font-medium text-gray-800">-{formatCNY(pnl.shipping_cost_cny + pnl.extra_order_cost_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">PayPal / 支付通道手续费</span>
                <span className="font-medium text-gray-800">-{formatCNY(pnl.payment_fee_cny)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-100">
                <span className="font-medium text-gray-700">订单毛利（毛利率 {pnl.gross_margin_pct.toFixed(1)}%）</span>
                <span className="font-bold text-emerald-700">{formatCNY(pnl.gross_profit_cny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">正式经营期运营费用</span>
                <span className="font-medium text-gray-800">-{formatCNY(pnl.operating_expenses_cny)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-100">
                <span className="font-semibold text-gray-900">经营净利润</span>
                <span className={`font-bold ${pnl.net_profit_cny >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {formatCNY(pnl.net_profit_cny)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Trend Table */}
      {pnl.monthly_trend && pnl.monthly_trend.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-base font-semibold text-gray-900">月度营收与利润趋势</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">月份</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500">成交订单</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500">净营业额 (RMB)</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500">订单毛利 (RMB)</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500">经营期费用 (RMB)</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500">月度净利润 (RMB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {pnl.monthly_trend.map((pt) => (
                  <tr key={pt.month} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-medium text-gray-900">{pt.month}</td>
                    <td className="px-6 py-3 text-right text-gray-700">{pt.orders}</td>
                    <td className="px-6 py-3 text-right font-medium text-gray-900">{formatCNY(pt.revenue_cny)}</td>
                    <td className="px-6 py-3 text-right text-emerald-700">{formatCNY(pt.gross_profit_cny)}</td>
                    <td className="px-6 py-3 text-right text-gray-600">{formatCNY(pt.operating_expenses_cny)}</td>
                    <td className={`px-6 py-3 text-right font-semibold ${pt.net_profit_cny >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {formatCNY(pt.net_profit_cny)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Accounting Parameters Settings Form */}
      <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2">
            <CalculatorIcon className="h-5 w-5 text-slate-600" />
            <div>
              <h3 className="text-base font-semibold text-gray-900">汇率与毛利测算参数设置</h3>
              <p className="text-xs text-gray-500">修改后实时生效，用于美金订单折算、PayPal 手续费默认估算与回本目标测算</p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <CheckCircleIcon className="h-4 w-4" />
            {savingSettings ? '保存中...' : '保存参数'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">默认汇率 (USD → CNY)</label>
            <input
              type="number"
              step="0.0001"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">目标/估算毛利率 (%)</label>
            <input
              type="number"
              step="0.5"
              value={marginPct}
              onChange={(e) => setMarginPct(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">PayPal 默认费率 (%)</label>
            <input
              type="number"
              step="0.1"
              value={feeRatePct}
              onChange={(e) => setFeeRatePct(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">PayPal 固定费 ($/单)</label>
            <input
              type="number"
              step="0.05"
              value={feeFixed}
              onChange={(e) => setFeeFixed(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">月房租 (¥)</label>
            <input
              type="number"
              step="10"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">首付租期 (月)</label>
            <input
              type="number"
              step="1"
              value={rentMonths}
              onChange={(e) => setRentMonths(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">租房中介费 (¥)</label>
            <input
              type="number"
              step="1"
              value={agencyFee}
              onChange={(e) => setAgencyFee(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">回本分摊目标 (月)</label>
            <input
              type="number"
              step="1"
              value={amortMonths}
              onChange={(e) => setAmortMonths(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
        </div>
      </form>
    </div>
  );
}
