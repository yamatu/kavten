'use client';

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ClipboardDocumentIcon,
  ArrowDownTrayIcon,
  SparklesIcon,
  CheckCircleIcon,
  DocumentCheckIcon,
} from '@heroicons/react/24/outline';
import { FinanceService, FinanceSummary } from '@/services/finance.service';

interface Props {
  summary: FinanceSummary;
  onRefresh: () => void;
}

const SAMPLE_IMPORT_JSON = `{
  "expenses": [
    {
      "expense_date": "2026-12-08",
      "phase": "startup",
      "category": "物流与包材",
      "asset_class": "consumable",
      "item_name": "加厚瓦楞发货纸箱 50 个",
      "quantity": 50,
      "unit_price_cny": 3.2,
      "amount_cny": 160,
      "payer": "self",
      "sync_reimbursement": true,
      "notes": "1688 首批发货耗材"
    }
  ],
  "samples": [],
  "fund_flows": [],
  "reimbursements": [],
  "product_costs": [
    { "sku": "KAV-TOYAN-L200", "cost_price_cny": 1000 }
  ]
}`;

export default function FinanceAIAgentTab({ summary, onRefresh }: Props) {
  const [jsonInput, setJsonInput] = useState('');
  const [dryRunResult, setDryRunResult] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const aiPromptText = `你是 Kavten（发动机模型跨境电商独立站 https://kavten.com）的专属 AI 财务官（AI CFO）。
当前账期阶段：${summary.settings.phase === 'startup' ? '前期启动阶段 (startup)' : '正式经营阶段 (operating)'}；默认汇率 USD/CNY = ${summary.settings.usd_to_cny_rate}；目标毛利率 = ${(summary.settings.target_gross_margin * 100).toFixed(1)}%。

每次我发给你微信/支付宝/淘宝/1688/货代/银行账单截图或文字时，请你：
1. 核对每一笔的日期、名称、金额（退款/退货/收到报销必须填负数！）、分类、资产属性（durable / consumable / operating_expense / deposit）与支付方（self=本人垫付，investor=妈妈直付，company=公司账户）。
2. 如果是本人垫付、需找妈妈报销的项目，设置 "sync_reimbursement": true（系统会自动双边记账进「支出明细」+「应收妈妈垫付台账」，切勿同时在 reimbursements 重复写一遍）。
3. 严禁虚构或漏算，先给出清晰的中文对账小结，最后严格输出一段可直接粘贴进 Kavten 后台「AI 财务对接中心」的纯 JSON（结构如下）：
{
  "expenses": [{ "expense_date": "YYYY-MM-DD", "phase": "${summary.settings.phase}", "category": "工具与测量|家具与仓储|数码与拍摄|电气与安全|办公与清洁|耗材与日用|房租|押金|中介费|水电费|广告推广|软件与AI订阅|物流与包材|售后与寄修|其他支出", "asset_class": "durable|consumable|operating_expense|deposit", "item_name": "...", "quantity": 1, "unit_price_cny": 0, "amount_cny": 0, "payer": "self|investor|company", "sync_reimbursement": true, "notes": "..." }],
  "samples": [{ "batch_name": "...", "purchase_date": "YYYY-MM-DD", "model_name": "...", "version": "Kit 散件|成品|配件", "quantity": 1, "unit_cost_cny": 0, "shipping_cost_cny": 0, "payer": "self|investor|company", "sync_reimbursement": false, "notes": "..." }],
  "fund_flows": [{ "flow_date": "YYYY-MM-DD", "flow_type": "investor_inflow|owner_capital|fee|return_to_investor|reimbursement_received", "party": "妈妈", "channel": "...", "amount_cny": 0, "notes": "..." }],
  "reimbursements": [{ "entry_date": "YYYY-MM-DD", "title": "收到妈妈报销", "amount_cny": -1000, "notes": "..." }],
  "product_costs": [{ "sku": "商品SKU", "cost_price_cny": 0 }]
}`;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPromptText);
      toast.success('AI 财务官 System Prompt 已复制，可直接粘贴到你的财务对话中');
    } catch {
      toast.error('复制失败，请手动选中复制');
    }
  };

  const handleCopySnapshotJson = async () => {
    setExporting(true);
    try {
      const data = await FinanceService.exportJson();
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      toast.success('全量财务 JSON 快照已复制到剪贴板，可直接发给 AI 财务查账');
    } catch (err: any) {
      toast.error(err?.message || '导出失败');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadJson = async () => {
    setExporting(true);
    try {
      const data = await FinanceService.exportJson();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kavten-finance-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('JSON 快照已下载');
    } catch (err: any) {
      toast.error(err?.message || '下载失败');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadCsv = async () => {
    setExporting(true);
    try {
      await FinanceService.downloadCsv();
      toast.success('Excel 中文账本 (CSV) 已下载');
    } catch (err: any) {
      toast.error(err?.message || '下载 CSV 失败');
    } finally {
      setExporting(false);
    }
  };

  const parseInput = () => {
    const raw = jsonInput.trim();
    if (!raw) {
      toast.error('请先粘贴 AI 财务生成的 JSON 数据');
      return null;
    }
    // Strip markdown code fences if the user copied ```json ... ```
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      toast.error('JSON 格式有误，请检查括号与逗号是否完整');
      return null;
    }
  };

  const handleDryRun = async () => {
    const parsed = parseInput();
    if (!parsed) return;
    setBusy(true);
    try {
      const res = await FinanceService.batchImport({ ...parsed, dry_run: true });
      setDryRunResult({
        expenses: res.expenses || 0,
        samples: res.samples || 0,
        fund_flows: res.fund_flows || 0,
        reimbursements: res.reimbursements || 0,
        product_costs: res.product_costs || 0,
      });
      toast.success('校验通过！请核对条数后点击「确认写入账本」');
    } catch (err: any) {
      toast.error(err?.message || '校验失败');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    const parsed = parseInput();
    if (!parsed) return;
    setBusy(true);
    try {
      const res = await FinanceService.batchImport({ ...parsed, dry_run: false });
      const imp = res.imported || {};
      const total = Object.values(imp).reduce((a, b) => a + Number(b || 0), 0);
      toast.success(`批量入账成功！共写入/更新 ${total} 条记录`);
      setDryRunResult(null);
      setJsonInput('');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || '入账失败，事务已回滚');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Export & AI Sync Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <SparklesIcon className="h-5 w-5 text-red-600" />
              <h2 className="text-base font-semibold text-gray-900">AI 财务官（AI CFO）双向对接中心</h2>
            </div>
            <p className="mt-1 text-xs text-gray-500 max-w-2xl">
              专门为你后续单独开「AI 财务对话」设计：随时一键把当前全量真实账本发给 AI 查账、做月报；再把 AI 解析好的新账单 JSON 校验后一键原子入账，永不手敲错账。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleCopySnapshotJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <ClipboardDocumentIcon className="h-4 w-4" />
              复制全量 JSON 给 AI 查账
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              下载 JSON 快照
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              导出 Excel 中文账本 (CSV)
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: AI Batch JSON Import Workbench */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">AI 记账 JSON 批量导入台</h3>
              <p className="text-xs text-gray-500 mt-0.5">自动剥离 Markdown 代码块，支持先预览校验再事务写入</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setJsonInput(SAMPLE_IMPORT_JSON);
                setDryRunResult(null);
              }}
              className="text-xs text-red-600 hover:underline font-medium"
            >
              填入示例格式
            </button>
          </div>

          <textarea
            rows={13}
            value={jsonInput}
            onChange={(e) => {
              setJsonInput(e.target.value);
              setDryRunResult(null);
            }}
            placeholder="把 AI 财务生成的 JSON（带或不带 ```json 都可以）粘贴到这里..."
            className="w-full rounded-lg border border-gray-300 bg-slate-50 p-3 font-mono text-xs text-gray-800 focus:border-slate-500 focus:bg-white focus:outline-none"
          />

          {dryRunResult && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900">
              <div className="font-semibold flex items-center gap-1.5 mb-1.5">
                <DocumentCheckIcon className="h-4 w-4" />
                校验通过（尚未写入数据库），即将入账：
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span>支出明细：<strong>{dryRunResult.expenses}</strong> 条</span>
                <span>样品存货：<strong>{dryRunResult.samples}</strong> 条</span>
                <span>资金流水：<strong>{dryRunResult.fund_flows}</strong> 条</span>
                <span>垫付台账：<strong>{dryRunResult.reimbursements}</strong> 条</span>
                <span>SKU 底价：<strong>{dryRunResult.product_costs}</strong> 条</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleDryRun}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              第一步：校验预览 (Dry Run)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCommitImport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              {busy ? '写入中...' : '第二步：确认写入账本'}
            </button>
          </div>
        </div>

        {/* Right: AI CFO Prompt Template + REST API Docs */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">AI 财务对话开场指令（System Prompt）</h3>
                <p className="text-xs text-gray-500">开新对话前点右侧一键复制，让新 AI 瞬间熟悉你的记账口径</p>
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200"
              >
                <ClipboardDocumentIcon className="h-3.5 w-3.5" /> 复制指令
              </button>
            </div>
            <pre className="max-h-56 overflow-y-auto rounded-lg bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap font-mono">
              {aiPromptText}
            </pre>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">开放给自动化 AI 财务的后端 API 清单</h3>
            <div className="space-y-2 text-xs font-mono">
              {[
                ['GET', '/api/v1/admin/finance/summary', '实时经营总览、毛利、净利与回本进度'],
                ['GET', '/api/v1/admin/finance/export?format=json|csv', '导出完整财务账本快照'],
                ['POST', '/api/v1/admin/finance/batch-import', '事务批量入账（支持 dry_run 校验）'],
                ['PUT', '/api/v1/admin/finance/orders/:id/costs', '按订单补录实付运费/PayPal费/拿货底价'],
                ['PUT', '/api/v1/admin/finance/product-costs', '按 SKU 批量同步人民币底价'],
              ].map(([method, path, desc]) => (
                <div key={path} className="flex items-start gap-2 rounded bg-gray-50 px-2.5 py-2 border border-gray-100">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${method === 'GET' ? 'bg-blue-100 text-blue-800' : method === 'POST' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {method}
                  </span>
                  <div className="min-w-0">
                    <div className="text-slate-800 break-all">{path}</div>
                    <div className="font-sans text-[11px] text-gray-500 mt-0.5">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
