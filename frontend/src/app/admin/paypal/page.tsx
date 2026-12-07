'use client';

import AdminLayout from '@/components/admin/AdminLayout';
import { useAdminI18n } from '@/lib/admin-i18n';
import { PayPalService, PaymentMethodService, type PaymentMethodAdminConfig } from '@/services';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';

type FormState = {
  enabled: boolean;
  mode: 'sandbox' | 'live';
  currency: string;
  webhook_id: string;
  client_id_sandbox: string;
  client_id_live: string;
  client_secret_sandbox: string;
  client_secret_live: string;
};

export default function AdminPayPalPage() {
  const { locale, t } = useAdminI18n();
  const qc = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['paypal', 'settings'],
    queryFn: () => PayPalService.getSettings(),
  });

  const {
    data: paymentMethodsData,
    isLoading: pmLoading,
    refetch: refetchPaymentMethods,
  } = useQuery({
    queryKey: ['admin', 'payment-methods'],
    queryFn: () => PaymentMethodService.getAdmin(),
  });

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodAdminConfig[]>([]);

  useEffect(() => {
    if (!paymentMethodsData) return;
    setPaymentMethods(paymentMethodsData);
  }, [paymentMethodsData]);

  const savePaymentMethodsMutation = useMutation({
    mutationFn: async () => {
      return PaymentMethodService.updateAdmin(
        paymentMethods.map((item, idx) => ({
          code: item.code,
          display_label: item.display_label,
          subtitle: item.subtitle,
          style_variant: item.style_variant,
          enabled: item.is_implemented ? item.enabled : false,
          show_on_pdp: item.show_on_pdp,
          show_on_checkout: item.show_on_checkout,
          sort_order: Number.isFinite(Number(item.sort_order)) ? Number(item.sort_order) : (idx + 1) * 10,
        }))
      );
    },
    onSuccess: async (saved) => {
      setPaymentMethods(saved);
      toast.success(locale === 'zh' ? '支付方式展示配置已保存' : 'Payment methods saved');
      await qc.invalidateQueries({ queryKey: ['admin', 'payment-methods'] });
      await qc.invalidateQueries({ queryKey: ['public', 'payment-methods'] });
      refetchPaymentMethods();
    },
    onError: (e: any) => toast.error(e?.message || (locale === 'zh' ? '保存支付方式失败' : 'Failed to save payment methods')),
  });

  const [form, setForm] = useState<FormState>({
    enabled: false,
    mode: 'sandbox',
    currency: 'USD',
    webhook_id: '',
    client_id_sandbox: '',
    client_id_live: '',
    client_secret_sandbox: '',
    client_secret_live: '',
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      enabled: Boolean((data as any).enabled),
      mode: ((data as any).mode === 'live' ? 'live' : 'sandbox') as any,
      currency: String((data as any).currency || 'USD'),
      webhook_id: String((data as any).webhook_id || ''),
      client_id_sandbox: String((data as any).client_id_sandbox || ''),
      client_id_live: String((data as any).client_id_live || ''),
      client_secret_sandbox: '',
      client_secret_live: '',
    });
  }, [data]);

  const effectiveClientId = useMemo(() => {
    return form.mode === 'live' ? form.client_id_live.trim() : form.client_id_sandbox.trim();
  }, [form.mode, form.client_id_live, form.client_id_sandbox]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Parameters<typeof PayPalService.updateSettings>[0] = {
        enabled: form.enabled,
        mode: form.mode,
        currency: form.currency.trim() || 'USD',
        webhook_id: form.webhook_id.trim(),
        client_id_sandbox: form.client_id_sandbox.trim(),
        client_id_live: form.client_id_live.trim(),
      };
      if (form.client_secret_sandbox.trim()) payload.client_secret_sandbox = form.client_secret_sandbox.trim();
      if (form.client_secret_live.trim()) payload.client_secret_live = form.client_secret_live.trim();
      return PayPalService.updateSettings(payload);
    },
    onSuccess: async () => {
      toast.success(t('paypal.saved', locale === 'zh' ? '已保存' : 'Saved'));
      await qc.invalidateQueries({ queryKey: ['paypal'] });
      await qc.invalidateQueries({ queryKey: ['public', 'paypal'] });
      setForm((p) => ({ ...p, client_secret_sandbox: '', client_secret_live: '' }));
      refetch();
    },
    onError: (e: any) => {
      if (!e?._apiToastShown) {
        toast.error(e?.response?.data?.message || e?.message || t('paypal.saveFailed', locale === 'zh' ? '保存失败' : 'Failed to save'));
      }
    },
  });

  const testMutation = useMutation({
    mutationFn: () => PayPalService.testConnection(),
    onSuccess: (res) => {
      toast.success(
        locale === 'zh'
          ? `PayPal ${res.mode === 'live' ? '正式环境 (Live)' : '沙箱环境 (Sandbox)'} 密钥校验通过！(${res.endpoint})`
          : `PayPal ${res.mode} API credentials verified! (${res.endpoint})`,
        { duration: 5000 }
      );
    },
    onError: (e: any) => {
      if (!e?._apiToastShown) {
        toast.error(e?.response?.data?.message || e?.message || (locale === 'zh' ? 'PayPal 连通性校验失败' : 'PayPal test failed'));
      }
    },
  });

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-6">
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-gray-900">
            {t('paypal.title', locale === 'zh' ? '支付方式与 PayPal 设置' : 'Payment Methods & PayPal Settings')}
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            {t(
              'paypal.subtitle',
              locale === 'zh'
                ? '统一管理前台商品页与结账页的支付方式展示、排序和文案，并配置 PayPal API 参数（已预留连连支付信用卡扩展位）。'
                : 'Manage storefront payment methods, ordering, and button labels across product and checkout pages, plus PayPal API settings.'
            )}
          </p>
        </div>

        {/* Storefront Payment Methods Registry */}
        <div className="bg-white rounded-lg shadow p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                {locale === 'zh' ? '前台支付方式展示与排序' : 'Storefront Payment Methods'}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {locale === 'zh'
                  ? '控制商品详情页和结账页显示的快捷支付按钮。未接入网关的渠道会自动锁定为预留状态。'
                  : 'Control which express payment buttons appear on product detail and checkout pages. Unintegrated gateways remain reserved.'}
              </p>
            </div>
            <button
              type="button"
              disabled={savePaymentMethodsMutation.isPending || pmLoading || paymentMethods.length === 0}
              onClick={() => savePaymentMethodsMutation.mutate()}
              className="inline-flex items-center rounded-md bg-gray-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {savePaymentMethodsMutation.isPending
                ? locale === 'zh' ? '保存中...' : 'Saving...'
                : locale === 'zh' ? '保存支付展示配置' : 'Save Payment Display'}
            </button>
          </div>

          {pmLoading ? (
            <div className="text-sm text-gray-500">{locale === 'zh' ? '加载支付方式...' : 'Loading payment methods...'}</div>
          ) : (
            <div className="space-y-3">
              {paymentMethods.map((pm, index) => (
                <div
                  key={pm.code}
                  className="rounded-lg border border-gray-200 p-4 space-y-3 bg-gray-50/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-gray-900">{pm.name}</span>
                      <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-gray-600">{pm.code}</span>
                      {pm.is_implemented ? (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                          {locale === 'zh' ? '可用' : 'Ready'}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          {locale === 'zh' ? '预留待接入' : 'Reserved (Coming Soon)'}
                        </span>
                      )}
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700">
                      <input
                        type="checkbox"
                        disabled={!pm.is_implemented}
                        checked={pm.is_implemented ? pm.enabled : false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPaymentMethods((prev) =>
                            prev.map((row, idx) => (idx === index ? { ...row, enabled: checked } : row))
                          );
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-yellow-600 focus:ring-yellow-500 disabled:opacity-40"
                      />
                      <span>{locale === 'zh' ? '启用渠道' : 'Enabled'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        {locale === 'zh' ? '按钮显示文案' : 'Button Label'}
                      </label>
                      <input
                        value={pm.display_label}
                        onChange={(e) => {
                          const value = e.target.value;
                          setPaymentMethods((prev) =>
                            prev.map((row, idx) => (idx === index ? { ...row, display_label: value } : row))
                          );
                        }}
                        className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        {locale === 'zh' ? '排序（小靠前）' : 'Sort Order'}
                      </label>
                      <input
                        type="number"
                        value={pm.sort_order}
                        onChange={(e) => {
                          const value = parseInt(e.target.value, 10);
                          setPaymentMethods((prev) =>
                            prev.map((row, idx) => (idx === index ? { ...row, sort_order: Number.isNaN(value) ? 0 : value } : row))
                          );
                        }}
                        className="block w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-gray-700">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        disabled={!pm.is_implemented}
                        checked={pm.show_on_pdp}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPaymentMethods((prev) =>
                            prev.map((row, idx) => (idx === index ? { ...row, show_on_pdp: checked } : row))
                          );
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-yellow-600 focus:ring-yellow-500 disabled:opacity-40"
                      />
                      <span>{locale === 'zh' ? '在商品详情页显示' : 'Show on Product Page'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        disabled={!pm.is_implemented}
                        checked={pm.show_on_checkout}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPaymentMethods((prev) =>
                            prev.map((row, idx) => (idx === index ? { ...row, show_on_checkout: checked } : row))
                          );
                        }}
                        className="h-4 w-4 rounded border-gray-300 text-yellow-600 focus:ring-yellow-500 disabled:opacity-40"
                      />
                      <span>{locale === 'zh' ? '在结账页显示' : 'Show on Checkout'}</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="bg-white rounded-lg shadow p-6">{t('common.loading', locale === 'zh' ? '加载中...' : 'Loading...')}</div>
        ) : isError ? (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-red-600">
              {String((error as any)?.message || (locale === 'zh' ? '加载失败' : 'Failed to load'))}
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 inline-flex items-center rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {t('common.retry', locale === 'zh' ? '重试' : 'Retry')}
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-gray-900">
                  {t('paypal.enable', locale === 'zh' ? '启用 PayPal' : 'Enable PayPal')}
                </div>
                <div className="text-xs text-gray-500">
                  {t('paypal.enableHint', locale === 'zh' ? '在结账页显示 PayPal' : 'Show PayPal on checkout')}
                </div>
              </div>
              <label className="inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 text-yellow-600 focus:ring-yellow-500 border-gray-300 rounded"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('paypal.mode', locale === 'zh' ? '模式' : 'Mode')}</label>
                <select
                  value={form.mode}
                  onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value === 'live' ? 'live' : 'sandbox' }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                >
                  <option value="sandbox">{t('paypal.mode.sandbox', locale === 'zh' ? 'Sandbox（测试）' : 'Sandbox')}</option>
                  <option value="live">{t('paypal.mode.live', locale === 'zh' ? 'Live（正式）' : 'Live')}</option>
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  {t('paypal.modeHint', locale === 'zh' ? 'Sandbox 用于测试；Live 用于真实收款' : 'Sandbox for testing, Live for real payments')}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('paypal.currency', locale === 'zh' ? '币种' : 'Currency')}</label>
                <input
                  value={form.currency}
                  onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder="USD"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('paypal.sandboxId', locale === 'zh' ? 'Sandbox Client ID' : 'Sandbox Client ID')}
                </label>
                <input
                  value={form.client_id_sandbox}
                  onChange={(e) => setForm((p) => ({ ...p, client_id_sandbox: e.target.value }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder="AQ... (Sandbox Client ID)"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('paypal.liveId', locale === 'zh' ? 'Live Client ID' : 'Live Client ID')}
                </label>
                <input
                  value={form.client_id_live}
                  onChange={(e) => setForm((p) => ({ ...p, client_id_live: e.target.value }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder="AQ... (Live Client ID)"
                />
              </div>
              <div className="rounded-md bg-gray-50 border border-gray-200 p-3 text-xs text-gray-600">
                <div className="font-semibold text-gray-800">{t('paypal.activeId', locale === 'zh' ? '当前使用的 Client ID' : 'Active Client ID')}</div>
                <div className="mt-1 font-mono break-all">{effectiveClientId || '—'}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('paypal.sandboxSecret', locale === 'zh' ? 'Sandbox Client Secret' : 'Sandbox Client Secret')}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.client_secret_sandbox}
                  onChange={(e) => setForm((p) => ({ ...p, client_secret_sandbox: e.target.value }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder={data?.has_client_secret_sandbox ? '已配置，输入新值可替换' : '输入 Sandbox Secret'}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('paypal.liveSecret', locale === 'zh' ? 'Live Client Secret' : 'Live Client Secret')}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.client_secret_live}
                  onChange={(e) => setForm((p) => ({ ...p, client_secret_live: e.target.value }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder={data?.has_client_secret_live ? '已配置，输入新值可替换' : '输入 Live Secret'}
                />
              </div>
            </div>
            <p className="text-xs text-gray-500">
              {t('paypal.secretHint', locale === 'zh' ? 'Client Secret 会在服务器端加密保存，仅用于 PayPal 支付和退款，不会回传到浏览器。' : 'Client Secrets are encrypted on the server and are never returned to the browser. They are required for PayPal refunds.')}
            </p>

            <div className="rounded-md border border-blue-200 bg-blue-50 p-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-800 mb-1">
                  {t('paypal.webhookId', locale === 'zh' ? 'Webhook ID' : 'Webhook ID')}
                </label>
                <input
                  value={form.webhook_id}
                  onChange={(e) => setForm((p) => ({ ...p, webhook_id: e.target.value }))}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-yellow-500 focus:ring-yellow-500"
                  placeholder="例如 8PT597110X687430LKGECATA"
                />
              </div>
              <p className="text-xs text-gray-600">
                {t(
                  'paypal.webhookHint',
                  locale === 'zh'
                    ? '在 PayPal 后台创建 Webhook，事件类型勾选「付款捕获已完成 (PAYMENT.CAPTURE.COMPLETED)」，然后将 Webhook ID 填到这里。支付结果会通过服务端捕获与 Webhook 双重校验。'
                    : 'Create a webhook in PayPal with the PAYMENT.CAPTURE.COMPLETED event, then paste its Webhook ID here. Payments are verified both on server-side capture and via this webhook.'
                )}
              </p>
              <div className="text-xs text-gray-600">
                <span className="font-semibold">Webhook URL:</span>{' '}
                <span className="font-mono break-all">
                  {typeof window !== 'undefined' ? `${window.location.origin.replace(/\/$/, '')}/api/v1/paypal/webhook` : '/api/v1/paypal/webhook'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={testMutation.isPending}
                onClick={() => testMutation.mutate()}
                className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                {testMutation.isPending
                  ? (locale === 'zh' ? '正在校验 PayPal 密钥...' : 'Testing PayPal API...')
                  : (locale === 'zh' ? '测试 PayPal 连通性（不扣款）' : 'Test PayPal Connection')}
              </button>
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex items-center rounded-md border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                {t('common.refresh', locale === 'zh' ? '刷新' : 'Refresh')}
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center rounded-md bg-yellow-500 px-4 py-2 text-sm font-semibold text-black hover:bg-yellow-600 disabled:opacity-60"
              >
                {saveMutation.isPending
                  ? t('common.saving', locale === 'zh' ? '保存中...' : 'Saving...')
                  : t('common.save', locale === 'zh' ? '保存' : 'Save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
