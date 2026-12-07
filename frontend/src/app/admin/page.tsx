'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  CubeIcon,
  ShoppingBagIcon,
  BanknotesIcon,
  BookOpenIcon,
  NewspaperIcon,
  ChatBubbleLeftRightIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
  SparklesIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import { DashboardService } from '@/services';
import { FinanceService, formatCNY, formatUSD } from '@/services/finance.service';
import { queryKeys } from '@/lib/react-query';
import { formatCurrency } from '@/lib/utils';
import { useAdminI18n } from '@/lib/admin-i18n';
import { useAuth } from '@/hooks/useAuth';

const emptyStats = {
  total_products: 0,
  active_products: 0,
  featured_products: 0,
  total_categories: 0,
  total_orders: 0,
  pending_orders: 0,
  completed_orders: 0,
  monthly_orders: 0,
  total_revenue: 0,
  monthly_revenue: 0,
  total_users: 0,
  active_users: 0,
  total_banners: 0,
  total_purchase_links: 0,
  total_manuals: 0,
  manual_linked_products: 0,
  published_blogs: 0,
  open_tickets: 0,
  unread_contacts: 0,
  low_stock_products: 0,
  products_with_cost: 0,
  total_customers: 0,
};

export default function AdminDashboard() {
  const { locale } = useAdminI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const zh = locale === 'zh';

  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: queryKeys.dashboard.stats(),
    queryFn: () => DashboardService.getDashboardStats(),
  });

  const { data: financeSummary } = useQuery({
    queryKey: ['admin-finance-summary-dashboard'],
    queryFn: () => FinanceService.getSummary(),
    enabled: isAdmin,
    retry: false,
  });

  const { data: recentOrders = [], isLoading: ordersLoading } = useQuery({
    queryKey: queryKeys.dashboard.recentOrders(5),
    queryFn: () => DashboardService.getRecentOrders(5, true),
  });

  const { data: topProducts = [], isLoading: productsLoading } = useQuery({
    queryKey: queryKeys.dashboard.topProducts(5),
    queryFn: () => DashboardService.getTopProducts(5, 30),
  });

  const stats = { ...emptyStats, ...(statsData || {}) };
  const pnl = financeSummary?.profit_and_loss;
  const startup = financeSummary?.startup_overview;
  const settlement = financeSummary?.cash_settlement;
  const breakeven = financeSummary?.breakeven;

  const fxRate = financeSummary?.settings?.usd_to_cny_rate || 6.6642;
  const revenueCNY = pnl ? pnl.net_revenue_cny : stats.total_revenue * fxRate;

  const inboxItems = [
    {
      label: zh ? '待处理订单' : 'Pending Orders',
      count: stats.pending_orders,
      href: '/admin/orders',
      tone: stats.pending_orders > 0 ? 'amber' : 'neutral',
    },
    {
      label: zh ? '待回复工单' : 'Open Tickets',
      count: stats.open_tickets,
      href: '/admin/tickets',
      tone: stats.open_tickets > 0 ? 'amber' : 'neutral',
    },
    {
      label: zh ? '未读联系消息' : 'Unread Messages',
      count: stats.unread_contacts,
      href: '/admin/contacts',
      tone: stats.unread_contacts > 0 ? 'blue' : 'neutral',
    },
    {
      label: zh ? '低库存/缺货商品' : 'Low Stock SKUs',
      count: stats.low_stock_products,
      href: '/admin/products',
      tone: stats.low_stock_products > 0 ? 'red' : 'neutral',
    },
    ...(pnl && pnl.orders_missing_shipping > 0
      ? [
          {
            label: zh ? '待补录运费订单' : 'Missing Shipping Cost',
            count: pnl.orders_missing_shipping,
            href: '/admin/finance?tab=orders',
            tone: 'red',
          },
        ]
      : []),
  ];

  const quickActions = [
    {
      title: zh ? '财务与利润核算' : 'Finance & Profit',
      desc: zh ? '记启动支出、补录运费、导出给 AI 财务' : 'Track startup ledger, shipping costs & P&L',
      href: '/admin/finance',
      icon: BanknotesIcon,
      accent: 'bg-red-50 text-red-700',
    },
    {
      title: zh ? 'PDF 说明书库' : 'PDF Manuals Library',
      desc: zh ? `管理 ${stats.total_manuals} 份发动机说明书并关联 SKU` : `Manage ${stats.total_manuals} engine PDFs & SKU links`,
      href: '/admin/manuals',
      icon: BookOpenIcon,
      accent: 'bg-slate-100 text-slate-800',
    },
    {
      title: zh ? '新增发动机商品' : 'Add Engine Product',
      desc: zh ? '上架新模型、规格与图片' : 'Publish a new engine kit or RC model',
      href: '/admin/products/new',
      icon: CubeIcon,
      accent: 'bg-blue-50 text-blue-700',
    },
    {
      title: zh ? '订单与履约管理' : 'Manage Orders',
      desc: zh ? '发货跟踪、物流单号与售后' : 'Track shipments, carriers & fulfillment',
      href: '/admin/orders',
      icon: ShoppingBagIcon,
      accent: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: zh ? '技术博客与指南' : 'Workshop Blog & Guides',
      desc: zh ? `已发布 ${stats.published_blogs} 篇 SEO 干货文章` : `${stats.published_blogs} published SEO articles`,
      href: '/admin/news',
      icon: NewspaperIcon,
      accent: 'bg-amber-50 text-amber-800',
    },
    {
      title: zh ? '社区论坛审核' : 'Community Forum',
      desc: zh ? '审核玩家发帖与技术答疑' : 'Moderate player builds & Q&A topics',
      href: '/admin/forum',
      icon: ChatBubbleLeftRightIcon,
      accent: 'bg-purple-50 text-purple-700',
    },
  ];

  const getOrderStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      completed: { label: zh ? '已完成' : 'Completed', cls: 'bg-emerald-50 text-emerald-700' },
      delivered: { label: zh ? '已送达' : 'Delivered', cls: 'bg-emerald-50 text-emerald-700' },
      shipped: { label: zh ? '已发货' : 'Shipped', cls: 'bg-indigo-50 text-indigo-700' },
      processing: { label: zh ? '处理中' : 'Processing', cls: 'bg-blue-50 text-blue-700' },
      paid: { label: zh ? '已付款' : 'Paid', cls: 'bg-emerald-50 text-emerald-700' },
      pending: { label: zh ? '待处理' : 'Pending', cls: 'bg-amber-50 text-amber-800' },
      cancelled: { label: zh ? '已取消' : 'Cancelled', cls: 'bg-red-50 text-red-700' },
    };
    const item = map[status] || { label: status, cls: 'bg-gray-100 text-gray-700' };
    return (
      <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${item.cls}`}>
        {item.label}
      </span>
    );
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {zh ? 'Kavten 经营指挥台' : 'Kavten Operations Dashboard'}
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              {zh
                ? '实时汇总商城营收、真实利润、前期启动投入进度、商品与 PDF 说明书资产'
                : 'Live store revenue, profit accounting, startup recovery, catalog and PDF manual health'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin/finance?tab=ai"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <SparklesIcon className="h-4 w-4 text-red-600" />
                {zh ? 'AI 财务对接' : 'AI CFO Sync'}
              </Link>
            )}
            <Link
              href="/admin/finance"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <BanknotesIcon className="h-4 w-4" />
              {zh ? '进入财务中心' : 'Open Finance'}
            </Link>
          </div>
        </div>

        {/* 4 Real Executive KPI Cards (Zero Hardcoded Fake Trends) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Card 1: Revenue & Orders */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">{zh ? '商城总营业额' : 'Store Revenue'}</span>
              <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <ShoppingBagIcon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              {statsLoading ? '...' : formatUSD(stats.total_revenue)}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-gray-500">
              <span>≈ {formatCNY(revenueCNY)}</span>
              <span>{zh ? `共 ${stats.total_orders} 单 · 本月 ${stats.monthly_orders} 单` : `${stats.total_orders} orders`}</span>
            </div>
          </div>

          {/* Card 2: Gross Profit & Net Profit */}
          <Link
            href="/admin/finance?tab=orders"
            className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:border-slate-300 transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">{zh ? '订单毛利 / 经营净利' : 'Gross & Net Profit'}</span>
              <span className="rounded-lg bg-red-50 p-2 text-red-700">
                <BanknotesIcon className="h-4 w-4" />
              </span>
            </div>
            <div className={`mt-2 text-2xl font-bold ${(pnl?.gross_profit_cny ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {pnl ? formatCNY(pnl.gross_profit_cny) : '¥0.00'}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-gray-500">
              <span>{zh ? `经营净利 ${formatCNY(pnl?.net_profit_cny || 0)}` : `Net ${formatCNY(pnl?.net_profit_cny || 0)}`}</span>
              <span className="font-medium text-emerald-700">
                {pnl ? `${pnl.gross_margin_pct.toFixed(1)}%` : '-'}
              </span>
            </div>
          </Link>

          {/* Card 3: Startup Investment & Break-Even */}
          <Link
            href="/admin/finance?tab=settlement"
            className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:border-slate-300 transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">{zh ? '前期启动总投入' : 'Startup Investment'}</span>
              <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {financeSummary?.settings?.phase === 'operating'
                  ? zh ? '正式经营期' : 'Operating'
                  : zh ? '启动期核算中' : 'Startup'}
              </span>
            </div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              {startup ? formatCNY(startup.total_investment_cny) : '-'}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-gray-500">
              <span>{zh ? `应收妈妈 ${formatCNY(settlement?.reimbursement_balance_cny || 0)}` : `Receivable ${formatCNY(settlement?.reimbursement_balance_cny || 0)}`}</span>
              <span className="font-medium text-red-700">
                {breakeven ? `${zh ? '回本' : 'Rec.'} ${breakeven.recovery_progress_pct.toFixed(1)}%` : ''}
              </span>
            </div>
          </Link>

          {/* Card 4: Catalog, SKU Cost & Manuals */}
          <Link
            href="/admin/manuals"
            className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:border-slate-300 transition-colors block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">{zh ? '在售商品 & PDF 说明书' : 'Catalog & PDF Manuals'}</span>
              <span className="rounded-lg bg-slate-100 p-2 text-slate-700">
                <BookOpenIcon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-gray-900">{stats.active_products}</span>
              <span className="text-xs text-gray-400">{zh ? '款在售' : 'active'}</span>
              <span className="text-gray-300">/</span>
              <span className="text-xl font-bold text-red-700">{stats.total_manuals}</span>
              <span className="text-xs text-gray-400">PDF</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-gray-500">
              <span>{zh ? `已录底价 ${stats.products_with_cost} 款` : `${stats.products_with_cost} SKUs costed`}</span>
              <span>{zh ? `${stats.published_blogs} 篇博客 · ${stats.total_customers} 客户` : `${stats.published_blogs} posts`}</span>
            </div>
          </Link>
        </div>

        {/* Actionable Inbox Strip */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <ExclamationTriangleIcon className="h-4 w-4 text-amber-600" />
              <span>{zh ? '今日待办与经营提醒' : 'Actionable Inbox'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {inboxItems.map((item) => {
                const badgeCls =
                  item.tone === 'red'
                    ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                    : item.tone === 'amber'
                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    : item.tone === 'blue'
                    ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100';
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${badgeCls}`}
                  >
                    <span>{item.label}</span>
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[11px] font-bold">
                      {item.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* 6 Kavten Model-Engine Quick Actions */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <Link
                key={qa.href}
                href={qa.href}
                className="group bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:border-slate-300 hover:shadow transition-all flex items-start gap-4"
              >
                <div className={`rounded-lg p-2.5 shrink-0 ${qa.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900 group-hover:text-red-700 transition-colors">
                      {qa.title}
                    </h3>
                    <ArrowRightIcon className="h-4 w-4 text-gray-300 group-hover:text-red-600 transition-colors" />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{qa.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Recent Orders & Top Products */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Orders */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                {zh ? '近期订单' : 'Recent Orders'}
              </h3>
              <Link href="/admin/orders" className="text-xs font-medium text-red-600 hover:text-red-700">
                {zh ? '全部订单 →' : 'View all →'}
              </Link>
            </div>
            <div className="p-5 flex-1">
              {ordersLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />)}
                </div>
              ) : recentOrders.length === 0 ? (
                <div className="py-10 text-center">
                  <ShoppingBagIcon className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">{zh ? '暂未产生客户订单' : 'No orders yet'}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {zh ? '接入 PayPal 收款并上线引流后，订单与毛利将在此实时呈现' : 'Orders will appear here as soon as customers check out'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {recentOrders.map((order) => (
                    <div key={order.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-900">#{order.order_number}</div>
                        <div className="text-xs text-gray-500 truncate">{order.customer_name || order.customer_email}</div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-semibold text-gray-900">{formatCurrency(order.total_amount)}</div>
                          {getOrderStatusBadge(order.status)}
                        </div>
                        <Link href={`/admin/orders/${order.id}`} className="text-gray-400 hover:text-gray-700">
                          <EyeIcon className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Top Products */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                {zh ? '近 30 天热销机型' : 'Top Selling Products (30d)'}
              </h3>
              <Link href="/admin/products" className="text-xs font-medium text-red-600 hover:text-red-700">
                {zh ? '全部商品 →' : 'View all →'}
              </Link>
            </div>
            <div className="p-5 flex-1">
              {productsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />)}
                </div>
              ) : topProducts.length === 0 ? (
                <div className="py-10 text-center">
                  <CubeIcon className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">{zh ? '暂无近 30 天销量排行' : 'No sales rankings yet'}</p>
                  <Link
                    href="/admin/finance?tab=orders"
                    className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-red-600 hover:underline"
                  >
                    {zh ? '先去完善主力机型 SKU 人民币采购底价 →' : 'Configure SKU RMB bottom costs →'}
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {topProducts.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">{p.name}</div>
                        <div className="text-xs text-gray-500 font-mono">SKU: {p.sku}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold text-gray-900">{formatCurrency(p.revenue)}</div>
                        <div className="text-xs text-gray-500">{p.total_sold} {zh ? '件' : 'sold'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
