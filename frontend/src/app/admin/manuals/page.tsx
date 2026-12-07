'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  BookOpenIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  ArrowUpTrayIcon,
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
  LinkIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  ManualAdminService,
  AdminManualItem,
  ManualProductRef,
} from '@/services/manual.admin.service';
import { ProductService } from '@/services';
import { Product } from '@/types';

const DOC_TYPES = [
  { value: 'manual', label: '组装/使用说明书 (manual)' },
  { value: 'wiring', label: '接线/点火图 (wiring)' },
  { value: 'parts', label: '零件爆炸图/配件表 (parts)' },
  { value: 'guide', label: '调试/养护指南 (guide)' },
];

const FUEL_TYPES = [
  { value: 'nitro', label: '甲醇 Nitro' },
  { value: 'gasoline', label: '汽油 Gasoline' },
  { value: 'electric', label: '电动 Electric' },
  { value: 'steam', label: '蒸汽 Steam' },
  { value: 'stirling', label: '斯特林 Stirling' },
  { value: 'turbojet', label: '涡喷 Turbojet' },
  { value: 'general', label: '通用 General' },
];

const LANGS = ['EN', 'ZH', 'DE', 'ES', 'JP', 'BILINGUAL'];

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function AdminManualsPage() {
  const [manuals, setManuals] = useState<AdminManualItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [langFilter, setLangFilter] = useState('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminManualItem | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [brand, setBrand] = useState('TOYAN');
  const [modelCode, setModelCode] = useState('');
  const [modelGroup, setModelGroup] = useState('');
  const [aliases, setAliases] = useState('');
  const [docType, setDocType] = useState('manual');
  const [fuelType, setFuelType] = useState('nitro');
  const [language, setLanguage] = useState('EN');
  const [pages, setPages] = useState('0');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [fileUrl, setFileUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [sortOrder, setSortOrder] = useState('100');
  const [isActive, setIsActive] = useState(true);
  const [linkedProducts, setLinkedProducts] = useState<Array<{ id: number; sku: string; name: string }>>([]);

  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [prodQuery, setProdQuery] = useState('');
  const [prodResults, setProdResults] = useState<Product[]>([]);
  const [saving, setSaving] = useState(false);

  const loadManuals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ManualAdminService.list();
      setManuals(data || []);
    } catch (err: any) {
      toast.error(err?.message || '加载 PDF 说明书库失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadManuals();
  }, [loadManuals]);

  useEffect(() => {
    if (!modalOpen || !prodQuery.trim()) {
      setProdResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await ProductService.getProducts({ search: prodQuery.trim(), page_size: 8 });
        setProdResults(res.data || []);
      } catch {
        // ignore search errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [modalOpen, prodQuery]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    manuals.forEach((m) => {
      if (m.brand) set.add(m.brand);
    });
    return Array.from(set).sort();
  }, [manuals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return manuals.filter((m) => {
      if (brandFilter !== 'all' && m.brand !== brandFilter) return false;
      if (fuelFilter !== 'all' && m.fuel_type !== fuelFilter) return false;
      if (langFilter !== 'all' && m.language !== langFilter) return false;
      if (q) {
        const hay = `${m.title} ${m.brand} ${m.model_code} ${m.model_group} ${m.aliases} ${m.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [manuals, search, brandFilter, fuelFilter, langFilter]);

  const totalLinks = useMemo(
    () => manuals.reduce((acc, m) => acc + (m.products?.length || 0), 0),
    [manuals]
  );
  const totalDownloads = useMemo(
    () => manuals.reduce((acc, m) => acc + (m.download_count || 0), 0),
    [manuals]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setSlug('');
    setBrand('TOYAN');
    setModelCode('');
    setModelGroup('');
    setAliases('');
    setDocType('manual');
    setFuelType('nitro');
    setLanguage('EN');
    setPages('0');
    setFileSizeBytes(0);
    setFileUrl('');
    setSummary('');
    setSortOrder('100');
    setIsActive(true);
    setLinkedProducts([]);
    setProdQuery('');
    setModalOpen(true);
  };

  const openEdit = (m: AdminManualItem) => {
    setEditing(m);
    setTitle(m.title || '');
    setSlug(m.slug || '');
    setBrand(m.brand || 'TOYAN');
    setModelCode(m.model_code || '');
    setModelGroup(m.model_group || '');
    setAliases(m.aliases || '');
    setDocType(m.doc_type || 'manual');
    setFuelType(m.fuel_type || 'nitro');
    setLanguage(m.language || 'EN');
    setPages(String(m.pages || 0));
    setFileSizeBytes(m.file_size_bytes || 0);
    setFileUrl(m.file_url || '');
    setSummary(m.summary || '');
    setSortOrder(String(m.sort_order || 100));
    setIsActive(m.is_active !== false);
    setLinkedProducts(
      (m.products || []).map((p: ManualProductRef) => ({
        id: p.product_id,
        sku: p.sku,
        name: p.name,
      }))
    );
    setProdQuery('');
    setModalOpen(true);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('请上传 .pdf 格式文件');
      return;
    }
    setUploadingPdf(true);
    try {
      const res = await ManualAdminService.uploadPdf(file);
      setFileUrl(res.file_url);
      setFileSizeBytes(res.file_size_bytes);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim());
      }
      toast.success(`PDF 上传成功（${formatFileSize(res.file_size_bytes)}）`);
    } catch (err: any) {
      toast.error(err?.message || 'PDF 上传失败');
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !modelCode.trim() || !fileUrl.trim()) {
      toast.error('请填写标题、型号编码，并上传或填写 PDF 文件路径');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        slug: slug.trim() || undefined,
        title: title.trim(),
        brand: brand.trim() || 'KAVTEN',
        model_code: modelCode.trim(),
        model_group: modelGroup.trim() || modelCode.trim(),
        aliases: aliases.trim(),
        doc_type: docType,
        fuel_type: fuelType,
        language,
        pages: Number(pages) || 0,
        file_size_bytes: fileSizeBytes,
        file_url: fileUrl.trim(),
        summary: summary.trim(),
        sort_order: Number(sortOrder) || 100,
        is_active: isActive,
        product_ids: linkedProducts.map((p) => p.id),
      };
      if (editing) {
        await ManualAdminService.update(editing.id, payload);
        toast.success('说明书已更新并自动刷新前台缓存');
      } else {
        await ManualAdminService.create(payload);
        toast.success('新说明书已发布到前台说明书库');
      }
      setModalOpen(false);
      loadManuals();
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: AdminManualItem) => {
    if (!window.confirm(`确定删除说明书「${m.title}」？前台页面和关联商品入口将同步移除。`)) return;
    try {
      await ManualAdminService.remove(m.id);
      toast.success('说明书已删除');
      loadManuals();
    } catch (err: any) {
      toast.error(err?.message || '删除失败');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
              <BookOpenIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">PDF 说明书库管理</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                统一管理各品牌发动机装配手册、接线图、零件表，并直接绑定到前台商品详情页的「Manuals」下载区
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/manuals"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <ArrowTopRightOnSquareIcon className="h-4 w-4" />
              预览前台说明书库
            </a>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <PlusIcon className="h-4 w-4" />
              上传新 PDF 说明书
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs text-gray-500">已收录说明书总数</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{manuals.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs text-gray-500">覆盖品牌数</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{brands.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs text-gray-500">说明书 ↔ 商品关联数</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{totalLinks}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <p className="text-xs text-gray-500">累计客户下载次数</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{totalDownloads}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜标题 / 型号 / 品牌..."
                className="pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-slate-500 w-56"
              />
            </div>
            <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
              <option value="all">全部品牌 ({brands.length})</option>
              {brands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <select value={fuelFilter} onChange={(e) => setFuelFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
              <option value="all">全部动力类型</option>
              {FUEL_TYPES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            <select value={langFilter} onChange={(e) => setLangFilter(e.target.value)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white">
              <option value="all">全部语言</option>
              {LANGS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <span className="text-xs text-gray-500">当前显示 {filtered.length} / {manuals.length} 份 PDF</span>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">正在加载 PDF 说明书库...</div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center text-sm text-gray-500">未找到匹配的 PDF 说明书</div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">品牌 / 型号</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">说明书标题与文件</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">分类 / 语言</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-500">关联商品</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">体积 / 下载</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                          {m.brand || 'KAVTEN'}
                        </span>
                        <div className="text-xs font-mono text-gray-600 mt-1">{m.model_code}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900 flex items-center gap-2">
                          <span>{m.title}</span>
                          {!m.is_active && (
                            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">已隐藏</span>
                          )}
                        </div>
                        <a
                          href={m.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                        >
                          查看 PDF 文件 <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-amber-50 text-amber-800 px-1.5 py-0.5 font-medium">{m.fuel_type}</span>
                          <span className="rounded bg-blue-50 text-blue-700 px-1.5 py-0.5 font-medium">{m.language}</span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-1">{m.doc_type}</div>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${(m.products?.length || 0) > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                          <LinkIcon className="h-3 w-3" />
                          {m.products?.length || 0} 款
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-xs text-gray-600">
                        <div>{formatFileSize(m.file_size_bytes)}</div>
                        <div className="text-[11px] text-gray-400">
                          {m.pages > 0 ? `${m.pages} 页 · ` : ''}{m.download_count} 次下载
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => openEdit(m)} className="p-1.5 text-gray-500 hover:text-gray-900 rounded hover:bg-gray-100" title="编辑">
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDelete(m)} className="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-red-50" title="删除">
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">{editing ? '编辑 PDF 说明书' : '上传新 PDF 说明书'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4">
              {/* Upload PDF box */}
              <div className="rounded-lg border-2 border-dashed border-gray-300 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-gray-800">上传 PDF 原文件（最大 35 MB，自动校验 PDF 头）</p>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {fileUrl ? `已就绪：${fileUrl} (${formatFileSize(fileSizeBytes)})` : '选择本地 .pdf 文件上传，或下方直接填写已有 /uploads/manuals/... 路径'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer shrink-0">
                    <ArrowUpTrayIcon className="h-4 w-4" />
                    {uploadingPdf ? '上传中...' : '选择 PDF 上传'}
                    <input type="file" accept=".pdf,application/pdf" onChange={handleUploadFile} className="hidden" disabled={uploadingPdf} />
                  </label>
                </div>
                <input
                  type="text"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="/uploads/manuals/example.pdf"
                  className="mt-3 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">说明书显示标题 *</label>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：TOYAN FS-V800G 4-Stroke V8 Assembly Manual (EN)" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">品牌</label>
                  <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="TOYAN / CISON / TECHING / RETROL" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">核心型号编码 *</label>
                  <input type="text" value={modelCode} onChange={(e) => setModelCode(e.target.value)} placeholder="例：FS-V800G / ST-NF2 / HM-01" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">型号分组</label>
                  <input type="text" value={modelGroup} onChange={(e) => setModelGroup(e.target.value)} placeholder="例：V800 Series" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">搜索别名（逗号分隔）</label>
                  <input type="text" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="V800, V8, FS-V800" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">文档类型</label>
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs bg-white">
                    {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">动力类型</label>
                  <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs bg-white">
                    {FUEL_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">语言</label>
                  <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs bg-white">
                    {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">页数</label>
                  <input type="number" min="0" value={pages} onChange={(e) => setPages(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">简介摘要（展示在前台卡片上）</label>
                <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="简述该说明书包含的核心装机步骤、正时校准或启动注意事项..." className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </div>

              {/* Linked Products Picker */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">关联商城商品（关联后，商品详情页会自动显示本 PDF 下载入口）</label>
                {linkedProducts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {linkedProducts.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs text-slate-800">
                        <span className="font-mono text-[11px]">{p.sku}</span>
                        <span className="max-w-[160px] truncate">{p.name}</span>
                        <button
                          type="button"
                          onClick={() => setLinkedProducts((prev) => prev.filter((x) => x.id !== p.id))}
                          className="text-gray-400 hover:text-red-600 ml-0.5"
                        >
                          <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder="搜索商品 SKU 或名称以绑定..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                {prodResults.length > 0 && (
                  <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow divide-y divide-gray-100">
                    {prodResults.map((p) => {
                      const already = linkedProducts.some((x) => x.id === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={already}
                          onClick={() => {
                            setLinkedProducts((prev) => [...prev, { id: p.id, sku: p.sku, name: p.name }]);
                            setProdQuery('');
                            setProdResults([]);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex justify-between gap-2 disabled:opacity-40"
                        >
                          <span className="truncate font-medium text-gray-900">{p.sku} · {p.name}</span>
                          <span className="text-gray-500 shrink-0">{already ? '已关联' : '+ 添加'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded border-gray-300 text-red-600" />
                  在前台说明书库公开显示
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-gray-500">排序权重</span>
                  <input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-xs" />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                  取消
                </button>
                <button type="submit" disabled={saving || uploadingPdf} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                  {saving ? '保存中...' : '保存说明书'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
