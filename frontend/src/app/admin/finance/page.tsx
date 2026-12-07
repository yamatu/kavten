'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  BanknotesIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  ChartPieIcon,
  ShoppingBagIcon,
  ReceiptPercentIcon,
  CubeIcon,
  ScaleIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  FinanceService,
  FinanceSummary,
  formatCNY,
  formatUSD,
} from '@/services/finance.service';
import FinanceOverviewTab from '@/components/admin/finance/FinanceOverviewTab';
import FinanceOrdersSkuTab from '@/components/admin/finance/FinanceOrdersSkuTab';
import FinanceExpensesTab from '@/components/admin/finance/FinanceExpensesTab';
import FinanceSamplesTab from '@/components/admin/finance/FinanceSamplesTab';
import FinanceSettlementTab from '@/components/admin/finance/FinanceSettlementTab';
import FinanceAIAgentTab from '@/components/admin/finance/FinanceAIAgentTab';

type TabKey = 'overview' | 'orders' | 'expenses' | 'samples' | 'settlement' | 'ai';

const TABS: Array<{ key: TabKey; label: string; icon: typeof ChartPieIcon }> = [
  { key: 'overview', label: '经营总览 & 回本', icon: ChartPieIcon },
  { key: 'orders', label: '订单利润 & SKU 底价', icon: ShoppingBagIcon },
  { key: 'expenses', label: '前期与运营支出', icon: ReceiptPercentIcon },
  { key: 'samples', label: '样品与存货台账', icon: CubeIcon },
  { key: 'settlement', label: '资金结算 & 应收妈妈', icon: ScaleIcon },
  { key: 'ai', label: 'AI 财务对接', icon: SparklesIcon },
];

function FinancePageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialTab = (searchParams.get('tab') as TabKey) || 'overview';
  const [activeTab, setActiveTab] = useState<TabKey>(
    TABS.some((t) => t.key === initialTab) ? initialTab : 'overview'
  );
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSummary = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await FinanceService.getSummary();
      setSummary(data);
    } catch (err: any) {
      toast.error(err?.message || '加载财务汇总失败');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(false);
  }, [loadSummary]);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    router.replace(`/admin/finance?tab=${tab}`, { scroll: false });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
                <BanknotesIcon className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-gray-900">财务与利润核算中心</h1>
                  {summary && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                        summary.settings.phase === 'startup'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {summary.settings.phase === 'startup' ? '前期启动核算中' : '正式经营期'}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 mt-0.5">
                  前期启动投入、样品存货、SKU 采购底价、国际运费、商城毛利/净利润与 AI 财务官一体化账本
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => FinanceService.downloadCsv().catch(() => toast.error('导出失败'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              导出 CSV
            </button>
            <button
              type="button"
              onClick={() => loadSummary(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <ArrowPathIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              刷新核算
            </button>
          </div>
        </div>

        {/* Top 4 Executive KPI Cards */}
        {loading || !summary ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-xl bg-white border border-gray-200 p-5 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Revenue */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>商城净营业额（已付款）</span>
                <span className="font-medium text-slate-600">{summary.profit_and_loss.paid_order_count} 单</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {formatCNY(summary.profit_and_loss.net_revenue_cny)}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>实收美金 {formatUSD(summary.profit_and_loss.revenue_usd - summary.profit_and_loss.refunded_usd)}</span>
                <span>汇率 {summary.settings.usd_to_cny_rate}</span>
              </div>
            </div>

            {/* KPI 2: Gross Profit */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>订单毛利（扣底价+运费+手续费）</span>
                <span className="font-semibold text-emerald-700">
                  {summary.profit_and_loss.gross_margin_pct.toFixed(1)}%
                </span>
              </div>
              <div className={`mt-2 text-2xl font-bold ${summary.profit_and_loss.gross_profit_cny >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {formatCNY(summary.profit_and_loss.gross_profit_cny)}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>经营净利润 {formatCNY(summary.profit_and_loss.net_profit_cny)}</span>
                {summary.profit_and_loss.orders_missing_shipping > 0 ? (
                  <span className="text-red-600 font-medium">
                    {summary.profit_and_loss.orders_missing_shipping} 单待补运费
                  </span>
                ) : (
                  <span>SKU底价 {summary.sku_cost_coverage.products_with_cost}/{summary.sku_cost_coverage.total_active_products}</span>
                )}
              </div>
            </div>

            {/* KPI 3: Startup Total Investment */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>前期启动总投入（含押金）</span>
                <span className="font-medium text-amber-700">
                  回本 {summary.breakeven.recovery_progress_pct.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {formatCNY(summary.startup_overview.total_investment_cny)}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>样品 {formatCNY(summary.startup_overview.sample_inventory_cny)}</span>
                <span>资产占比 {summary.startup_overview.total_investment_cny > 0 ? ((summary.startup_overview.recoverable_assets_cny / summary.startup_overview.total_investment_cny) * 100).toFixed(1) : '0'}%</span>
              </div>
            </div>

            {/* KPI 4: Settlement & Cash */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>应收妈妈垫付余额</span>
                <span className="font-medium text-slate-600">{summary.cash_settlement.reimbursement_count} 笔台账</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-red-700">
                {formatCNY(summary.cash_settlement.reimbursement_balance_cny)}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>卡上余额 {formatCNY(summary.cash_settlement.owner_cash_on_hand_cny)}</span>
                <span>结清后 {formatCNY(summary.cash_settlement.post_settlement_cash_cny)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Tabs Navigation */}
        <div className="border-b border-gray-200 overflow-x-auto">
          <nav className="-mb-px flex space-x-1 sm:space-x-4" aria-label="Finance Sections">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => switchTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                    active
                      ? 'border-red-600 text-red-700'
                      : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Body */}
        {summary && (
          <div>
            {activeTab === 'overview' && (
              <FinanceOverviewTab summary={summary} onRefresh={() => loadSummary(true)} />
            )}
            {activeTab === 'orders' && (
              <FinanceOrdersSkuTab summary={summary} onRefresh={() => loadSummary(true)} />
            )}
            {activeTab === 'expenses' && (
              <FinanceExpensesTab summary={summary} onRefresh={() => loadSummary(true)} />
            )}
            {activeTab === 'samples' && (
              <FinanceSamplesTab onRefresh={() => loadSummary(true)} />
            )}
            {activeTab === 'settlement' && (
              <FinanceSettlementTab summary={summary} onRefresh={() => loadSummary(true)} />
            )}
            {activeTab === 'ai' && (
              <FinanceAIAgentTab summary={summary} onRefresh={() => loadSummary(true)} />
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default function AdminFinancePage() {
  return (
    <Suspense
      fallback={
        <AdminLayout>
          <div className="p-10 text-center text-sm text-gray-500">加载财务与利润核算中心...</div>
        </AdminLayout>
      }
    >
      <FinancePageInner />
    </Suspense>
  );
}
