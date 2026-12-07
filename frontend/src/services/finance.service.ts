import { apiClient } from '@/lib/api';
import { APIResponse } from '@/types';

export interface FinanceSetting {
  id: number;
  usd_to_cny_rate: number;
  target_gross_margin: number;
  default_payment_fee_rate: number;
  default_payment_fee_fixed_usd: number;
  monthly_rent_cny: number;
  rent_agency_fee_cny: number;
  rent_months: number;
  amortization_months: number;
  phase: 'startup' | 'operating' | string;
  startup_locked_at?: string | null;
  notes: string;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceCategoryBreakdown {
  category: string;
  asset_class: string;
  count: number;
  amount_cny: number;
  ratio: number;
}

export interface FinanceStartupOverview {
  sample_inventory_cny: number;
  sample_count: number;
  office_materials_cny: number;
  office_materials_count: number;
  rent_cny: number;
  agency_fee_cny: number;
  utilities_cny: number;
  deposit_cny: number;
  other_operating_cny: number;
  total_investment_cny: number;
  cost_basis_cny: number;
  consumables_cny: number;
  durables_cny: number;
  consumed_cost_cny: number;
  recoverable_assets_cny: number;
  monthly_housing_cost_cny: number;
  category_breakdown: FinanceCategoryBreakdown[];
}

export interface FinanceCashSettlement {
  investor_inflow_cny: number;
  owner_seed_cny: number;
  inflow_subtotal_cny: number;
  withdrawal_fees_cny: number;
  available_funds_cny: number;
  owner_paid_expenses_cny: number;
  investor_direct_pay_cny: number;
  company_paid_expenses_cny: number;
  balance_before_return_cny: number;
  investor_total_invested_cny: number;
  investor_should_bear_cny: number;
  should_return_to_investor_cny: number;
  returned_to_investor_cny: number;
  reimbursement_paid_cny: number;
  settlement_diff_cny: number;
  reimbursement_balance_cny: number;
  reimbursement_count: number;
  owner_cash_on_hand_cny: number;
  post_settlement_cash_cny: number;
}

export interface FinanceMonthlyPoint {
  month: string;
  orders: number;
  revenue_cny: number;
  gross_profit_cny: number;
  operating_expenses_cny: number;
  net_profit_cny: number;
}

export interface FinanceProfitAndLoss {
  filter_month: string;
  filter_phase: string;
  paid_order_count: number;
  pending_order_count: number;
  revenue_usd: number;
  revenue_cny: number;
  refunded_usd: number;
  refunded_cny: number;
  net_revenue_cny: number;
  sample_sales_revenue_cny: number;
  cogs_cny: number;
  estimated_cogs_items: number;
  shipping_cost_cny: number;
  orders_missing_shipping: number;
  payment_fee_cny: number;
  extra_order_cost_cny: number;
  gross_profit_cny: number;
  gross_margin_pct: number;
  operating_expenses_cny: number;
  net_profit_cny: number;
  net_margin_pct: number;
  monthly_trend: FinanceMonthlyPoint[];
}

export interface FinanceBreakeven {
  assumed_gross_margin: number;
  sales_needed_full_recovery_cny: number;
  sales_needed_full_recovery_usd: number;
  monthly_sales_12m_cny: number;
  monthly_sales_12m_usd: number;
  monthly_sales_cover_housing_cny: number;
  monthly_sales_cover_housing_usd: number;
  recovered_gross_profit_cny: number;
  recovery_progress_pct: number;
  remaining_to_recover_cny: number;
  remaining_sales_needed_cny: number;
}

export interface FinanceSKUCoverage {
  total_active_products: number;
  products_with_cost: number;
  sample_linked_count: number;
}

export interface FinanceSummary {
  settings: FinanceSetting;
  startup_overview: FinanceStartupOverview;
  cash_settlement: FinanceCashSettlement;
  profit_and_loss: FinanceProfitAndLoss;
  breakeven: FinanceBreakeven;
  sku_cost_coverage: FinanceSKUCoverage;
  generated_at: string;
}

export interface FinanceExpense {
  id: number;
  expense_date: string;
  period_month: string;
  phase: string;
  category: string;
  asset_class: string;
  item_name: string;
  quantity: number;
  unit_price_cny: number;
  amount_cny: number;
  payer: string;
  payment_status: string;
  is_reimbursable: boolean;
  notes: string;
  source: string;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceExpenseInput {
  expense_date?: string;
  period_month?: string;
  phase?: string;
  category?: string;
  asset_class?: string;
  item_name: string;
  quantity?: number;
  unit_price_cny?: number;
  amount_cny: number;
  payer?: string;
  payment_status?: string;
  is_reimbursable?: boolean;
  sync_reimbursement?: boolean;
  notes?: string;
  source?: string;
}

export interface FinanceSampleItem {
  id: number;
  batch_name: string;
  purchase_date: string;
  supplier_sku: string;
  model_name: string;
  version: string;
  product_id?: number | null;
  product?: {
    id: number;
    sku: string;
    name: string;
    slug?: string;
    brand?: string;
    price?: number;
  } | null;
  quantity: number;
  unit_cost_cny: number;
  shipping_cost_cny: number;
  total_cost_cny: number;
  lead_time: string;
  payer: string;
  payment_status: string;
  status: string;
  sold_order_id?: number | null;
  sold_revenue_cny: number;
  notes: string;
}

export interface FinanceSampleInput {
  batch_name?: string;
  purchase_date?: string;
  supplier_sku?: string;
  model_name: string;
  version?: string;
  product_id?: number | null;
  quantity?: number;
  unit_cost_cny?: number;
  shipping_cost_cny?: number;
  total_cost_cny?: number;
  lead_time?: string;
  payer?: string;
  payment_status?: string;
  status?: string;
  sold_order_id?: number | null;
  sold_revenue_cny?: number;
  notes?: string;
  sync_product_cost?: boolean;
  sync_reimbursement?: boolean;
}

export interface FinanceFundFlow {
  id: number;
  flow_date: string;
  flow_type: string;
  party: string;
  channel: string;
  amount_cny: number;
  original_currency: string;
  original_amount: number;
  fx_rate: number;
  notes: string;
}

export interface FinanceReimbursementRow {
  id: number;
  entry_date: string;
  title: string;
  amount_cny: number;
  expense_id?: number | null;
  sample_id?: number | null;
  notes: string;
  running_balance_cny: number;
}

export interface FinanceOrderProfitItem {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price_usd: number;
  total_price_usd: number;
  unit_cost_cny: number;
  effective_cost_cny: number;
  cost_estimated: boolean;
}

export interface FinanceOrderProfitRow {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  status: string;
  payment_status: string;
  shipping_country: string;
  tracking_number: string;
  created_at: string;
  fx_rate: number;
  total_amount_usd: number;
  shipping_fee_usd: number;
  refunded_amount_usd: number;
  net_revenue_cny: number;
  cogs_cny: number;
  has_estimated_cogs: boolean;
  actual_shipping_cost_cny: number;
  missing_shipping_cost: boolean;
  payment_fee_usd: number;
  payment_fee_cny: number;
  payment_fee_estimated: boolean;
  extra_cost_cny: number;
  gross_profit_cny: number;
  gross_margin_pct: number;
  cost_notes: string;
  items: FinanceOrderProfitItem[];
}

export interface FinanceProductCostRow {
  id: number;
  sku: string;
  name: string;
  brand: string;
  price_usd: number;
  price_cny: number;
  cost_price_cny?: number | null;
  weight_kg?: number | null;
  stock_quantity: number;
  est_margin_pct?: number | null;
}

export interface FinanceProductCostPage {
  items: FinanceProductCostRow[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface FinanceBatchImportPayload {
  dry_run?: boolean;
  expenses?: FinanceExpenseInput[];
  samples?: FinanceSampleInput[];
  fund_flows?: Partial<FinanceFundFlow>[];
  reimbursements?: Array<{ entry_date?: string; title: string; amount_cny: number; notes?: string }>;
  product_costs?: Array<{ product_id?: number; sku?: string; cost_price_cny: number }>;
}

function unwrap<T>(res: { data: APIResponse<T> }, fallbackMsg: string): T {
  if (res.data?.success && res.data.data !== undefined) {
    return res.data.data;
  }
  throw new Error(res.data?.message || res.data?.error || fallbackMsg);
}

export class FinanceService {
  static async getSummary(params?: { month?: string; phase?: string }): Promise<FinanceSummary> {
    const qs = new URLSearchParams();
    if (params?.month) qs.set('month', params.month);
    if (params?.phase) qs.set('phase', params.phase);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<APIResponse<FinanceSummary>>(`/admin/finance/summary${suffix}`);
    return unwrap(res, 'Failed to load finance summary');
  }

  static async updateSettings(payload: Partial<FinanceSetting>): Promise<FinanceSetting> {
    const res = await apiClient.put<APIResponse<FinanceSetting>>('/admin/finance/settings', payload);
    return unwrap(res, 'Failed to update finance settings');
  }

  static async toggleStartupLock(lock: boolean): Promise<FinanceSetting> {
    const res = await apiClient.post<APIResponse<FinanceSetting>>('/admin/finance/lock-startup', { lock });
    return unwrap(res, 'Failed to update phase');
  }

  static async listExpenses(params?: {
    phase?: string;
    category?: string;
    payer?: string;
    search?: string;
  }): Promise<FinanceExpense[]> {
    const qs = new URLSearchParams();
    if (params?.phase && params.phase !== 'all') qs.set('phase', params.phase);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.payer && params.payer !== 'all') qs.set('payer', params.payer);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<APIResponse<FinanceExpense[]>>(`/admin/finance/expenses${suffix}`);
    return unwrap(res, 'Failed to load expenses');
  }

  static async createExpense(payload: FinanceExpenseInput): Promise<FinanceExpense> {
    const res = await apiClient.post<APIResponse<FinanceExpense>>('/admin/finance/expenses', payload);
    return unwrap(res, 'Failed to create expense');
  }

  static async updateExpense(id: number, payload: FinanceExpenseInput): Promise<FinanceExpense> {
    const res = await apiClient.put<APIResponse<FinanceExpense>>(`/admin/finance/expenses/${id}`, payload);
    return unwrap(res, 'Failed to update expense');
  }

  static async deleteExpense(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/finance/expenses/${id}`);
    if (!res.data?.success) throw new Error(res.data?.message || 'Failed to delete expense');
  }

  static async listSamples(): Promise<FinanceSampleItem[]> {
    const res = await apiClient.get<APIResponse<FinanceSampleItem[]>>('/admin/finance/samples');
    return unwrap(res, 'Failed to load samples');
  }

  static async createSample(payload: FinanceSampleInput): Promise<FinanceSampleItem> {
    const res = await apiClient.post<APIResponse<FinanceSampleItem>>('/admin/finance/samples', payload);
    return unwrap(res, 'Failed to create sample');
  }

  static async updateSample(id: number, payload: FinanceSampleInput): Promise<FinanceSampleItem> {
    const res = await apiClient.put<APIResponse<FinanceSampleItem>>(`/admin/finance/samples/${id}`, payload);
    return unwrap(res, 'Failed to update sample');
  }

  static async deleteSample(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/finance/samples/${id}`);
    if (!res.data?.success) throw new Error(res.data?.message || 'Failed to delete sample');
  }

  static async listFundFlows(): Promise<FinanceFundFlow[]> {
    const res = await apiClient.get<APIResponse<FinanceFundFlow[]>>('/admin/finance/fund-flows');
    return unwrap(res, 'Failed to load fund flows');
  }

  static async createFundFlow(payload: Partial<FinanceFundFlow>): Promise<FinanceFundFlow> {
    const res = await apiClient.post<APIResponse<FinanceFundFlow>>('/admin/finance/fund-flows', payload);
    return unwrap(res, 'Failed to create fund flow');
  }

  static async deleteFundFlow(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/finance/fund-flows/${id}`);
    if (!res.data?.success) throw new Error(res.data?.message || 'Failed to delete fund flow');
  }

  static async listReimbursements(): Promise<FinanceReimbursementRow[]> {
    const res = await apiClient.get<APIResponse<FinanceReimbursementRow[]>>('/admin/finance/reimbursements');
    return unwrap(res, 'Failed to load reimbursements');
  }

  static async createReimbursement(payload: {
    entry_date?: string;
    title: string;
    amount_cny: number;
    notes?: string;
  }): Promise<FinanceReimbursementRow> {
    const res = await apiClient.post<APIResponse<FinanceReimbursementRow>>('/admin/finance/reimbursements', payload);
    return unwrap(res, 'Failed to create reimbursement');
  }

  static async deleteReimbursement(id: number): Promise<void> {
    const res = await apiClient.delete<APIResponse<unknown>>(`/admin/finance/reimbursements/${id}`);
    if (!res.data?.success) throw new Error(res.data?.message || 'Failed to delete reimbursement');
  }

  static async listOrderProfits(params?: { status?: string; search?: string }): Promise<FinanceOrderProfitRow[]> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<APIResponse<FinanceOrderProfitRow[]>>(`/admin/finance/orders${suffix}`);
    return unwrap(res, 'Failed to load order profit ledger');
  }

  static async updateOrderCosts(
    orderId: number,
    payload: {
      actual_shipping_cost_cny?: number;
      extra_cost_cny?: number;
      payment_fee_usd?: number;
      fx_rate_to_cny?: number;
      cost_notes?: string;
      sync_product_costs?: boolean;
      items?: Array<{ order_item_id: number; unit_cost_cny: number }>;
    }
  ): Promise<FinanceOrderProfitRow> {
    const res = await apiClient.put<APIResponse<FinanceOrderProfitRow>>(`/admin/finance/orders/${orderId}/costs`, payload);
    return unwrap(res, 'Failed to save order costs');
  }

  static async listProductCosts(params?: {
    page?: number;
    page_size?: number;
    brand?: string;
    missing_cost?: 'all' | 'true' | 'false';
    search?: string;
  }): Promise<FinanceProductCostPage> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.page_size) qs.set('page_size', String(params.page_size));
    if (params?.brand && params.brand !== 'all') qs.set('brand', params.brand);
    if (params?.missing_cost && params.missing_cost !== 'all') qs.set('missing_cost', params.missing_cost);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<APIResponse<FinanceProductCostPage>>(`/admin/finance/product-costs${suffix}`);
    return unwrap(res, 'Failed to load product costs');
  }

  static async batchUpdateProductCosts(
    items: Array<{ product_id?: number; sku?: string; cost_price_cny: number }>
  ): Promise<{ updated: number }> {
    const res = await apiClient.put<APIResponse<{ updated: number }>>('/admin/finance/product-costs', { items });
    return unwrap(res, 'Failed to save SKU costs');
  }

  static async batchImport(payload: FinanceBatchImportPayload): Promise<{
    dry_run?: boolean;
    expenses?: number;
    samples?: number;
    fund_flows?: number;
    reimbursements?: number;
    product_costs?: number;
    imported?: Record<string, number>;
    summary?: FinanceSummary;
  }> {
    const res = await apiClient.post<APIResponse<any>>('/admin/finance/batch-import', payload);
    return unwrap(res, 'Batch import failed');
  }

  static async exportJson(): Promise<Record<string, unknown>> {
    const res = await apiClient.get<APIResponse<Record<string, unknown>>>('/admin/finance/export?format=json');
    return unwrap(res, 'Failed to export finance snapshot');
  }

  static async downloadCsv(): Promise<void> {
    const res = await apiClient.get<Blob>('/admin/finance/export?format=csv', {
      responseType: 'blob',
    });
    const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kavten-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }
}

export function formatCNY(amount: number | undefined | null): string {
  const n = Number(amount || 0);
  const abs = Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `-¥${abs}` : `¥${abs}`;
}

export function formatUSD(amount: number | undefined | null): string {
  const n = Number(amount || 0);
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `-$${abs}` : `$${abs}`;
}
