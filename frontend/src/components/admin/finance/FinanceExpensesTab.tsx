'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  FinanceService,
  FinanceExpense,
  FinanceSummary,
  formatCNY,
} from '@/services/finance.service';

interface Props {
  summary: FinanceSummary;
  onRefresh: () => void;
}

const CATEGORIES = [
  '工具与测量',
  '家具与仓储',
  '数码与拍摄',
  '电气与安全',
  '办公与清洁',
  '耗材与日用',
  '房租',
  '押金',
  '中介费',
  '水电费',
  '广告推广',
  '软件与AI订阅',
  '物流与包材',
  '售后与寄修',
  '其他支出',
];

const ASSET_CLASS_LABELS: Record<string, { label: string; cls: string }> = {
  durable: { label: '耐用品/资产', cls: 'bg-emerald-50 text-emerald-700' },
  consumable: { label: '消耗品', cls: 'bg-amber-50 text-amber-700' },
  operating_expense: { label: '运营费用', cls: 'bg-slate-100 text-slate-700' },
  deposit: { label: '可退押金', cls: 'bg-blue-50 text-blue-700' },
};

const PAYER_LABELS: Record<string, string> = {
  self: '本人支付/垫付',
  investor: '妈妈直付',
  company: '公司公账',
};

export default function FinanceExpensesTab({ summary, onRefresh }: Props) {
  const [rows, setRows] = useState<FinanceExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [phaseFilter, setPhaseFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [payerFilter, setPayerFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceExpense | null>(null);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [phase, setPhase] = useState(summary.settings.phase || 'startup');
  const [category, setCategory] = useState('工具与测量');
  const [assetClass, setAssetClass] = useState('durable');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [amountCny, setAmountCny] = useState('');
  const [payer, setPayer] = useState('self');
  const [syncReimbursement, setSyncReimbursement] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await FinanceService.listExpenses({
        phase: phaseFilter,
        category: categoryFilter,
        payer: payerFilter,
        search,
      });
      setRows(data);
    } catch (err: any) {
      toast.error(err?.message || '加载支出明细失败');
    } finally {
      setLoading(false);
    }
  }, [phaseFilter, categoryFilter, payerFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setPhase(summary.settings.phase || 'startup');
    setCategory('工具与测量');
    setAssetClass('durable');
    setItemName('');
    setQuantity('1');
    setUnitPrice('');
    setAmountCny('');
    setPayer('self');
    setSyncReimbursement(true);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (row: FinanceExpense) => {
    setEditing(row);
    setExpenseDate(row.expense_date);
    setPhase(row.phase);
    setCategory(row.category);
    setAssetClass(row.asset_class);
    setItemName(row.item_name);
    setQuantity(String(row.quantity));
    setUnitPrice(String(row.unit_price_cny));
    setAmountCny(String(row.amount_cny));
    setPayer(row.payer);
    setSyncReimbursement(false);
    setNotes(row.notes || '');
    setModalOpen(true);
  };

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    if (cat === '押金') setAssetClass('deposit');
    else if (cat === '耗材与日用') setAssetClass('consumable');
    else if (['工具与测量', '家具与仓储', '数码与拍摄', '电气与安全', '办公与清洁'].includes(cat)) setAssetClass('durable');
    else setAssetClass('operating_expense');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      toast.error('请填写支出项目名称');
      return;
    }
    const amt = Number(amountCny);
    if (Number.isNaN(amt)) {
      toast.error('请填写有效金额（退款可填负数）');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        expense_date: expenseDate,
        phase,
        category,
        asset_class: assetClass,
        item_name: itemName.trim(),
        quantity: Number(quantity) || 1,
        unit_price_cny: unitPrice !== '' ? Number(unitPrice) : amt / (Number(quantity) || 1),
        amount_cny: amt,
        payer,
        is_reimbursable: payer === 'self' && syncReimbursement,
        sync_reimbursement: !editing && payer === 'self' && syncReimbursement,
        notes: notes.trim(),
      };
      if (editing) {
        await FinanceService.updateExpense(editing.id, payload);
        toast.success('支出记录已更新');
      } else {
        await FinanceService.createExpense(payload);
        toast.success(payload.sync_reimbursement ? '支出已入账并同步到应收妈妈台账' : '支出已入账');
      }
      setModalOpen(false);
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: FinanceExpense) => {
    if (!window.confirm(`确定删除「${row.item_name}」（${formatCNY(row.amount_cny)}）？`)) return;
    try {
      await FinanceService.deleteExpense(row.id);
      toast.success('已删除');
      load();
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '删除失败');
    }
  };

  const filteredSum = rows.reduce((acc, r) => acc + Number(r.amount_cny || 0), 0);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜物品名 / 备注..."
              className="pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-slate-500 w-44"
            />
          </div>
          <select value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
            <option value="all">全部阶段</option>
            <option value="startup">前期启动 (Startup)</option>
            <option value="operating">正式经营 (Operating)</option>
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
            <option value="all">全部分类</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={payerFilter} onChange={(e) => setPayerFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
            <option value="all">全部支付方</option>
            <option value="self">本人支付/垫付</option>
            <option value="investor">妈妈直付</option>
            <option value="company">公司公账</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-600">
            筛选小计：<strong>{rows.length}</strong> 条 · <strong className="text-gray-900 text-sm">{formatCNY(filteredSum)}</strong>
          </span>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <PlusIcon className="h-4 w-4" />
            记一笔支出 / 退款
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-sm text-gray-500">加载支出明细...</div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">暂无匹配支出记录</div>
          ) : (
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">日期 / 阶段</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">分类 / 属性</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">项目名称 / 备注</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">数量 × 单价</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">金额 (RMB)</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">支付方</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {rows.map((r) => {
                  const ac = ASSET_CLASS_LABELS[r.asset_class] || { label: r.asset_class, cls: 'bg-gray-100 text-gray-700' };
                  return (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="text-gray-900 font-medium">{r.expense_date}</div>
                        <span className={`inline-flex text-[11px] px-1.5 py-0.5 rounded mt-0.5 ${r.phase === 'startup' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {r.phase === 'startup' ? '启动期' : '经营期'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="text-gray-800 font-medium">{r.category}</div>
                        <span className={`inline-flex text-[11px] px-1.5 py-0.5 rounded mt-0.5 ${ac.cls}`}>
                          {ac.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-gray-900">{r.item_name}</div>
                        {r.notes && <div className="text-xs text-gray-500 mt-0.5">{r.notes}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap text-xs text-gray-500">
                        {r.quantity} × {formatCNY(r.unit_price_cny)}
                      </td>
                      <td className={`px-4 py-2.5 text-right whitespace-nowrap font-semibold ${r.amount_cny < 0 ? 'text-emerald-700' : 'text-gray-900'}`}>
                        {formatCNY(r.amount_cny)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-xs text-gray-600">
                        {PAYER_LABELS[r.payer] || r.payer}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => openEdit(r)} className="p-1.5 text-gray-500 hover:text-gray-900 rounded hover:bg-gray-100" title="编辑">
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDelete(r)} className="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-red-50" title="删除">
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">{editing ? '编辑支出记录' : '新增支出 / 退款冲减'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">日期</label>
                  <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">归属阶段</label>
                  <select value={phase} onChange={(e) => setPhase(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="startup">前期启动 (Startup)</option>
                    <option value="operating">正式经营 (Operating)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">支出分类</label>
                  <select value={category} onChange={(e) => handleCategoryChange(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">资产属性</label>
                  <select value={assetClass} onChange={(e) => setAssetClass(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                    <option value="durable">耐用品 / 可留存资产</option>
                    <option value="consumable">消耗品（已消耗）</option>
                    <option value="operating_expense">运营费用（房租/水电/广告）</option>
                    <option value="deposit">可退押金</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">物品/费用名称 *</label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="例：高强度内六角扳手 / 2027年1月电费 / 退货冲减"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">数量</label>
                  <input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">单价 (¥)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => {
                      setUnitPrice(e.target.value);
                      const q = Number(quantity) || 1;
                      const u = Number(e.target.value);
                      if (!Number.isNaN(u) && e.target.value !== '') setAmountCny(String(Math.round(q * u * 100) / 100));
                    }}
                    placeholder="选填"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">总金额 (¥) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountCny}
                    onChange={(e) => setAmountCny(e.target.value)}
                    placeholder="退款填负数"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">支付方</label>
                <select value={payer} onChange={(e) => setPayer(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
                  <option value="self">本人支付 / 垫付 (self)</option>
                  <option value="investor">妈妈直接支付 (investor)</option>
                  <option value="company">公司/店铺账户 (company)</option>
                </select>
              </div>

              {!editing && payer === 'self' && (
                <label className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncReimbursement}
                    onChange={(e) => setSyncReimbursement(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-red-600"
                  />
                  <span>
                    <strong>同步记入「应收妈妈垫付台账」</strong>（如果是你个人垫付、需要找妈妈报销的项目请勾选；若用店铺已有备用金直接开销则取消勾选）
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">备注</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="渠道、用途或退货说明" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                  取消
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                  {saving ? '保存中...' : '保存入账'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
