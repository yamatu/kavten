'use client';

import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  CheckCircleIcon,
  ClipboardDocumentIcon,
  KeyIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import { apiClient } from '@/lib/api';

interface GoogleOAuthView {
  google_enabled: boolean;
  google_client_id: string;
  has_google_client_secret: boolean;
  authorized_origin: string;
  redirect_uri: string;
}

export default function AdminOAuthPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [hasSecret, setHasSecret] = useState(false);
  const [origin, setOrigin] = useState('https://kavten.com');
  const [redirectUri, setRedirectUri] = useState('https://kavten.com/api/v1/customer/auth/google/callback');

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<{ success: boolean; data?: GoogleOAuthView }>('/admin/oauth/google')
      .then((res) => {
        if (!alive || !res.data?.data) return;
        const d = res.data.data;
        setEnabled(Boolean(d.google_enabled));
        setClientId(d.google_client_id || '');
        setHasSecret(Boolean(d.has_google_client_secret));
        if (d.authorized_origin) setOrigin(d.authorized_origin);
        if (d.redirect_uri) setRedirectUri(d.redirect_uri);
      })
      .catch(() => {
        toast.error('加载 Google 登录配置失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`已复制 ${label}`);
    } catch {
      toast.error('复制失败');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.put<{ success: boolean; message?: string; data?: GoogleOAuthView }>(
        '/admin/oauth/google',
        {
          google_enabled: enabled,
          google_client_id: clientId.trim(),
          google_client_secret: clientSecret.trim(),
        },
      );
      if (res.data?.success && res.data.data) {
        setHasSecret(Boolean(res.data.data.has_google_client_secret));
        setClientSecret('');
        toast.success(res.data.message || 'Google 登录配置已保存！前台已即时生效');
      } else {
        toast.error(res.data?.message || '保存失败');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Google 第三方登录 (OAuth 2.0)</h1>
            <p className="mt-1 text-sm text-gray-500">
              配置完成后，前台登录页、注册页与结算页将自动显示「Continue with Google」一键登录按钮。
            </p>
          </div>
          {enabled && hasSecret && clientId ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
              <CheckCircleIcon className="h-4 w-4" />
              已启用并生效
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-700">
              未启用 / 待填写密钥
            </span>
          )}
        </div>

        {/* Google Cloud Console Reference Box */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-blue-950">
            <ShieldCheckIcon className="h-5 w-5 text-blue-600" />
            Google Cloud Console 必填 URI（直接复制填入创建页面）
          </div>
          <div className="space-y-2.5 text-xs">
            <div>
              <p className="font-semibold text-blue-900 mb-1">1. 已获授权的 JavaScript 来源 (Authorized JavaScript origins)</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 font-mono text-gray-900">
                  {origin}
                </code>
                <button
                  type="button"
                  onClick={() => void copy(origin, 'JavaScript 来源')}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-2 font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <ClipboardDocumentIcon className="h-4 w-4" />
                  复制
                </button>
              </div>
            </div>
            <div>
              <p className="font-semibold text-blue-900 mb-1">2. 已获授权的重定向 URI (Authorized redirect URIs)</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 font-mono text-gray-900 break-all">
                  {redirectUri}
                </code>
                <button
                  type="button"
                  onClick={() => void copy(redirectUri, '重定向 URI')}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-2 font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <ClipboardDocumentIcon className="h-4 w-4" />
                  复制
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Configuration Form */}
        <form onSubmit={handleSave} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
          {loading ? (
            <div className="py-10 text-center text-sm text-gray-500">加载配置中...</div>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-gray-900">启用 Google 一键登录</p>
                  <p className="text-xs text-gray-500">开启后前台客户可直接用 Google 账号注册并登录，自动同步头像和姓名</p>
                </div>
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </label>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Google 客户端 ID (Client ID)
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="例如：1234567890-xxxxxxxx.apps.googleusercontent.com"
                  className="block w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1.5">
                  <KeyIcon className="h-4 w-4 text-gray-400" />
                  Google 客户端密钥 (Client Secret)
                  {hasSecret && (
                    <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      已加密保存
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={hasSecret ? '已保存密钥（留空保持不变，填新值则覆盖）' : '例如：GOCSPX-xxxxxxxxxxxxxxxxxxxx'}
                  className="block w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? '保存中...' : '保存 Google 登录配置'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </AdminLayout>
  );
}
