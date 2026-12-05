'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  BookOpenIcon,
  ChatBubbleLeftEllipsisIcon,
  CheckCircleIcon,
  CubeIcon,
  MagnifyingGlassIcon,
  QuestionMarkCircleIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { ForumImagePicker, timeAgo } from '@/components/forum/ForumUI';
import ForumRichEditor, { type ForumRichEditorHandle } from '@/components/forum/ForumRichEditor';
import ForumVideoPicker from '@/components/forum/ForumVideoPicker';
import {
  ForumService,
  forumTopicPath,
  type ForumCategory,
  type ForumPostType,
  type ForumProductRef,
  type ForumVideo,
} from '@/services/forum.service';
import { consumeForumComposerHandoff } from '@/lib/forum-draft-handoff';
import { formatCurrency, getProductImageUrl } from '@/lib/utils';
import { useCustomer } from '@/store/customer.store';

const POST_TYPE_OPTIONS: Array<{
  key: ForumPostType;
  label: string;
  hint: string;
  placeholder: string;
}> = [
  {
    key: 'showcase',
    label: 'Build Showcase',
    hint: 'Show off a finished engine, cold-start run, or custom build.',
    placeholder: 'e.g. First cold start on my CISON V8 — custom walnut base & brass exhaust',
  },
  {
    key: 'question',
    label: 'Help & Question',
    hint: 'Get tuning, carb, ignition, or assembly troubleshooting help.',
    placeholder: "e.g. My CISON V8 won't idle after break-in — carb needle settings?",
  },
  {
    key: 'guide',
    label: 'Workshop Guide',
    hint: 'Share a step-by-step tutorial, setup chart, or mod walkthrough.',
    placeholder: 'e.g. Complete break-in & fuel mix guide for 4-stroke inline model engines',
  },
  {
    key: 'discussion',
    label: 'Discussion',
    hint: 'Compare kits, fuels, tools, or talk shop with fellow makers.',
    placeholder: 'e.g. What oil ratio works best for long bench runs on small 2-strokes?',
  },
];

const POST_TEMPLATES: Record<ForumPostType, string> = {
  showcase: `## Build Overview\nShare the story behind your build and any custom mods.\n\n## Setup & Tuning\n- **Engine / Kit:** \n- **Fuel & Oil:** \n- **Ignition / Cooling:** \n\n## Run Notes\nDrag photos from your computer or below directly into this spot!`,
  question: `## What Happened\nDescribe the symptom clearly (e.g. won't fire, stalls at idle, overheating).\n\n## My Setup\n- **Engine / Kit:** \n- **Fuel / Oil / Plug:** \n- **Carb Settings:** \n\n## What I Already Tried\n- `,
  guide: `## Tools & Materials\n- \n\n## Step 1: Preparation\nExplain the first step and insert photos inline where helpful.\n\n## Step 2: Assembly / Tuning\n`,
  discussion: `## Topic\nShare your thoughts or comparison points with the community.\n\n- `,
};

const DRAFT_KEY = 'kv-forum-draft-v1';
const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 20000;

interface ComposerDraft {
  v: 1;
  savedAt: number;
  categoryId: number;
  postType: ForumPostType;
  engineSpec: string;
  title: string;
  content: string;
  images: string[];
  videos: ForumVideo[];
  productId: number | null;
}

export default function ForumComposer() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = Number(params?.get('edit') || 0) || null;
  const presetProduct = Number(params?.get('product') || 0) || null;
  const presetCategory = params?.get('category') || '';
  const presetTypeParam = (params?.get('type') || '').trim().toLowerCase();
  const presetPostType: ForumPostType | null = POST_TYPE_OPTIONS.some((o) => o.key === presetTypeParam)
    ? (presetTypeParam as ForumPostType)
    : null;
  const hasHandoffParam = params?.get('handoff') === '1';
  const { isAuthenticated, customer } = useCustomer();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [postType, setPostType] = useState<ForumPostType>(presetPostType || 'showcase');
  const [engineSpec, setEngineSpec] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<ForumVideo[]>([]);
  const [productId, setProductId] = useState<number | null>(presetProduct);
  const [linkedProduct, setLinkedProduct] = useState<ForumProductRef | null>(null);
  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<ForumProductRef[]>([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [handoffCategorySlug, setHandoffCategorySlug] = useState('');
  const [saving, setSaving] = useState(false);
  const editorRef = useRef<ForumRichEditorHandle>(null);
  const productPickerRef = useRef<HTMLDivElement>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const draftReadyRef = useRef(false);
  const submittedRef = useRef(false);

  // Restore seamless handoff from ProductDiscussions quick composer, or fallback to localStorage draft.
  useEffect(() => {
    if (!editId) {
      const handoff = hasHandoffParam ? consumeForumComposerHandoff() : null;
      if (handoff) {
        if (handoff.postType && POST_TYPE_OPTIONS.some((o) => o.key === handoff.postType)) {
          setPostType(handoff.postType);
        }
        setTitle(handoff.title || '');
        setContent(handoff.content || '');
        setImages(handoff.images || []);
        setEngineSpec(handoff.engineSpec || '');
        if (handoff.productId) setProductId(handoff.productId);
        if (handoff.categorySlug) setHandoffCategorySlug(handoff.categorySlug);
        if (handoff.title || handoff.content || handoff.images.length) {
          toast.success('Draft carried over from product page');
        }
        draftReadyRef.current = true;
        return;
      }
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const d = JSON.parse(raw) as Partial<ComposerDraft>;
          const fresh = typeof d.savedAt === 'number' && Date.now() - d.savedAt < DRAFT_TTL_MS;
          if (fresh && (d.title || d.content)) {
            if (!presetCategory && d.categoryId) setCategoryId(d.categoryId);
            if (!presetPostType && d.postType && POST_TYPE_OPTIONS.some((o) => o.key === d.postType)) setPostType(d.postType);
            setEngineSpec(d.engineSpec || '');
            setTitle(d.title || '');
            setImages(Array.isArray(d.images) ? d.images : []);
            setVideos(Array.isArray(d.videos) ? d.videos : []);
            setContent(d.content || '');
            if (!presetProduct && d.productId) setProductId(d.productId);
            setRestoredAt(d.savedAt as number);
          } else {
            window.localStorage.removeItem(DRAFT_KEY);
          }
        }
      } catch {
        // private mode or a corrupt draft: start clean
      }
    }
    draftReadyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load linked product preview card whenever productId changes
  useEffect(() => {
    if (!productId) {
      setLinkedProduct(null);
      return;
    }
    if (linkedProduct?.id === productId) return;
    ForumService.getProductRef(productId)
      .then((ref) => setLinkedProduct(ref))
      .catch(() => setLinkedProduct(null));
  }, [productId, linkedProduct?.id]);

  // Close inline product dropdown when clicking outside
  useEffect(() => {
    if (!pickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (productPickerRef.current && !productPickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [pickerOpen]);

  // Debounced product search for linking a model engine
  useEffect(() => {
    if (!pickerOpen) return;
    const timer = window.setTimeout(() => {
      setSearchingProducts(true);
      ForumService.searchProducts(productQuery.trim(), 8)
        .then(setProductResults)
        .catch(() => setProductResults([]))
        .finally(() => setSearchingProducts(false));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [pickerOpen, productQuery]);

  // Autosave the draft shortly after the author stops typing.
  useEffect(() => {
    if (editId || !draftReadyRef.current || submittedRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        const hasSomething = title.trim() || content.trim() || engineSpec.trim() || images.length || videos.length;
        if (!hasSomething) {
          window.localStorage.removeItem(DRAFT_KEY);
          setDraftSaved(false);
          return;
        }
        const draft: ComposerDraft = { v: 1, savedAt: Date.now(), categoryId, postType, engineSpec, title, content, images, videos, productId };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        setDraftSaved(true);
      } catch {
        // storage full / disabled
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [editId, categoryId, postType, engineSpec, title, content, images, videos, productId]);

  // Edits are not drafted, so warn before leaving with unsaved changes.
  useEffect(() => {
    if (!editId) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [editId]);

  const discardDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    setTitle('');
    setEngineSpec('');
    setImages([]);
    setVideos([]);
    editorRef.current?.replaceMarkdown('');
    setRestoredAt(null);
    setDraftSaved(false);
  };

  const removeVideoByKey = useCallback((key: string) => {
    setVideos((cur) => cur.filter((v) => `${v.provider}:${v.video_id}` !== key));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(`/login?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [isAuthenticated, router]);

  useEffect(() => {
    ForumService.categories()
      .then((cats) => {
        setCategories(cats);
        const targetSlug = handoffCategorySlug || presetCategory;
        const preset = targetSlug ? cats.find((c) => c.slug === targetSlug) : undefined;
        const initial = preset || cats.find((c) => c.slug === 'builds-showcase') || cats[0];
        setCategoryId((cur) => (cur && cats.some((c) => c.id === cur) ? cur : initial?.id || 0));
      })
      .catch(() => undefined);
  }, [presetCategory, handoffCategorySlug]);

  useEffect(() => {
    if (!editId || !isAuthenticated) return;
    ForumService.thread(editId)
      .then(({ post }) => {
        if (!post.is_mine) {
          toast.error('You can only edit your own topics');
          router.replace('/forum');
          return;
        }
        setCategoryId(post.category_id);
        setPostType((post.post_type as ForumPostType) || 'showcase');
        setEngineSpec(post.engine_spec || '');
        setTitle(post.title);
        setContent(post.content);
        setImages(post.image_list || []);
        setVideos(post.video_list || []);
        setProductId(post.product_id || null);
      })
      .catch(() => router.replace('/forum'));
  }, [editId, isAuthenticated, router]);

  const submit = async () => {
    if (saving) return;
    if (Array.from(content).length > MAX_BODY) return toast.error(`Post is too long (max ${MAX_BODY.toLocaleString()} characters)`);
    if (title.trim().length < 6) return toast.error('Title must be at least 6 characters');
    if (content.trim().length < 10) return toast.error('Please describe your topic (at least 10 characters)');
    if (!categoryId) return toast.error('Please choose a category');
    setSaving(true);
    try {
      const input = {
        category_id: categoryId,
        post_type: postType,
        engine_spec: engineSpec.trim(),
        title,
        content,
        images,
        videos,
        product_id: productId,
      };
      if (editId) {
        const { status } = await ForumService.updatePost(editId, input);
        submittedRef.current = true;
        toast.success(status === 'pending' ? 'Saved — your changes will appear after review.' : 'Topic updated');
        router.push(`/forum/${editId}`);
      } else {
        const { post, message } = await ForumService.createPost(input);
        submittedRef.current = true;
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {
          // ignore
        }
        toast.success(message || 'Topic created', { duration: 6000 });
        router.push(forumTopicPath(post));
      }
    } catch {
      // API layer shows the server message
    } finally {
      setSaving(false);
    }
  };

  if (isAuthenticated && !customer?.display_name) {
    return (
      <Layout>
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">Choose a display name first</h1>
          <p className="mt-2 text-slate-600">Your display name and avatar are shown next to everything you post.</p>
          <Link href="/account/community?returnUrl=/forum/new" className="kv-btn kv-btn-red mt-6 inline-flex">Set up community profile</Link>
        </div>
      </Layout>
    );
  }

  const activeTypeMeta = POST_TYPE_OPTIONS.find((t) => t.key === postType) || POST_TYPE_OPTIONS[0];
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const renderTypeIcon = (key: ForumPostType) => {
    if (key === 'showcase') return <SparklesIcon className="h-4 w-4 text-amber-600" />;
    if (key === 'question') return <QuestionMarkCircleIcon className="h-4 w-4 text-teal-600" />;
    if (key === 'guide') return <BookOpenIcon className="h-4 w-4 text-emerald-600" />;
    return <ChatBubbleLeftEllipsisIcon className="h-4 w-4 text-slate-600" />;
  };

  return (
    <Layout>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Link href="/forum" className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-muted)] hover:text-[var(--site-primary)]">
              ← Back to Model Engine Forum
            </Link>
            <h1 className="kv-display mt-1 text-2xl font-extrabold text-[var(--site-ink)] sm:text-3xl">
              {editId ? 'Edit topic' : 'Start a new topic'}
            </h1>
          </div>
          <span className="rounded-full border border-[#e3d7c3] bg-[var(--site-cream)] px-3 py-1 text-xs font-bold text-[var(--site-muted)]">
            Photos &amp; video covers supported
          </span>
        </div>

        <div className="mt-5 space-y-6 rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 shadow-[0_8px_24px_rgba(31,27,24,0.06)] sm:p-7">
          {/* 1. Category selector */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-sm font-extrabold text-[var(--site-ink)]">1. Choose Category</label>
              {selectedCategory?.description ? (
                <span className="hidden text-xs text-[var(--site-muted)] sm:inline">{selectedCategory.description}</span>
              ) : null}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => {
                const active = c.id === categoryId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryId(c.id)}
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'border-[var(--site-ink)] bg-[var(--site-ink)] text-white shadow-[2px_2px_0_rgba(31,27,24,0.18)]'
                        : 'border-[#e4d8c5] bg-[#fffcf7] text-[var(--site-ink)] hover:border-[var(--site-ink)]'
                    }`}
                  >
                    <p className="text-xs font-extrabold sm:text-sm">{c.name}</p>
                    {c.description ? (
                      <p className={`mt-0.5 line-clamp-1 text-[11px] ${active ? 'text-white/75' : 'text-[var(--site-muted)]'}`}>
                        {c.description}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Topic format */}
          <div>
            <label className="block text-sm font-extrabold text-[var(--site-ink)]">2. Topic Format</label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {POST_TYPE_OPTIONS.map((opt) => {
                const active = postType === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPostType(opt.key)}
                    className={`rounded-xl border-2 p-3 text-left transition ${
                      active
                        ? 'border-[var(--site-primary)] bg-[#fff6f6] shadow-[2px_2px_0_rgba(204,24,30,0.16)]'
                        : 'border-[#e4d8c5] bg-white hover:border-[var(--site-ink)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {renderTypeIcon(opt.key)}
                      <span className="text-xs font-extrabold text-[var(--site-ink)]">{opt.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--site-muted)]">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Title & Linked Kavten Product */}
          <div className="grid gap-4 sm:grid-cols-[1fr_320px]">
            <div>
              <label htmlFor="title" className="block text-sm font-extrabold text-[var(--site-ink)]">
                Title <span className="text-[var(--site-primary)]">*</span>
              </label>
              <input
                id="title"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (e.ctrlKey || e.metaKey) void submit();
                  else editorRef.current?.focus();
                }}
                enterKeyHint="next"
                placeholder={activeTypeMeta.placeholder}
                className="mt-1.5 w-full rounded-xl border-2 border-[#dfd3c0] bg-white px-3.5 py-2.5 text-base font-medium sm:text-sm text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none"
              />
            </div>

            <div ref={productPickerRef} className="relative">
              <label htmlFor="linked-product-search" className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--site-ink)]">
                <CubeIcon className="h-4 w-4 text-[var(--site-primary)]" />
                <span>Link a Kavten Product</span>
              </label>

              {linkedProduct && !pickerOpen ? (
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border-2 border-[var(--site-ink)] bg-[#fffaf0] px-2.5 py-1.5">
                  <img
                    src={getProductImageUrl(linkedProduct.image_url ? [linkedProduct.image_url] : [], '/images/default-product.svg')}
                    alt={linkedProduct.name}
                    className="h-7 w-7 shrink-0 rounded-md border border-[#e3d7c3] bg-white object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    title="Change linked product"
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-extrabold text-[var(--site-ink)]">{linkedProduct.name}</p>
                    <p className="truncate text-[10px] font-semibold text-[var(--site-muted)]">
                      {linkedProduct.sku || 'Linked'} · Click to change
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductId(null);
                      setLinkedProduct(null);
                      setProductQuery('');
                    }}
                    className="shrink-0 rounded-full p-1 text-slate-400 transition hover:bg-white hover:text-red-600"
                    aria-label="Remove linked product"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="relative mt-1.5">
                  <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-primary)]" />
                  <input
                    id="linked-product-search"
                    value={productQuery}
                    onFocus={() => setPickerOpen(true)}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setPickerOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setPickerOpen(false);
                    }}
                    placeholder="Search engine, brand, or SKU..."
                    autoComplete="off"
                    className="w-full rounded-xl border-2 border-[#dfd3c0] bg-white py-2.5 pl-9 pr-8 text-base sm:text-sm text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none"
                  />
                  {productQuery || pickerOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProductQuery('');
                        setPickerOpen(false);
                      }}
                      aria-label="Close product picker"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[var(--site-ink)]"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              )}

              {pickerOpen ? (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-xl border-2 border-[var(--site-ink)] bg-white shadow-[0_14px_30px_rgba(31,27,24,0.16)]">
                  <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                    {searchingProducts ? (
                      <p className="p-3 text-xs font-semibold text-slate-500">Searching products…</p>
                    ) : productResults.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500">No matching products found.</p>
                    ) : (
                      productResults.map((prod) => {
                        const isSelected = prod.id === productId;
                        return (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => {
                              setProductId(prod.id);
                              setLinkedProduct(prod);
                              setProductQuery('');
                              setPickerOpen(false);
                            }}
                            className={`flex w-full items-center gap-2.5 p-2.5 text-left transition hover:bg-[#fffaf2] ${
                              isSelected ? 'bg-[#fff6f6]' : ''
                            }`}
                          >
                            <img
                              src={getProductImageUrl(prod.image_url ? [prod.image_url] : [], '/images/default-product.svg')}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-lg border border-[#e6dac6] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[var(--site-ink)]">{prod.name}</p>
                              <p className="truncate text-[11px] text-[var(--site-muted)]">
                                {prod.sku}
                                {prod.price > 0 ? ` · ${formatCurrency(prod.price)}` : ''}
                              </p>
                            </div>
                            {isSelected ? (
                              <span className="shrink-0 rounded-full bg-[var(--site-primary)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                                Linked
                              </span>
                            ) : null}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="border-t border-[#efe5d4] bg-[#fffaf0] px-3 py-1.5 text-[11px] font-semibold text-[var(--site-muted)]">
                    Auto-syncs to that model&apos;s Product Discussion Board &amp; Product Page
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          {/* 4. Visual WYSIWYG Details Editor (Reddit / WPS style, zero code syntax) */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-extrabold text-[var(--site-ink)]">
                <span>
                  Details <span className="text-[var(--site-primary)]">*</span>
                </span>
                {!editId && draftSaved ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700" aria-live="polite">
                    <CheckCircleIcon className="h-3.5 w-3.5" />
                    Draft saved
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  const tpl = POST_TEMPLATES[postType];
                  const next = content.trim() ? `${content.trimEnd()}\n\n${tpl}` : tpl;
                  editorRef.current?.replaceMarkdown(next);
                  toast.success(`Inserted ${activeTypeMeta.label} template`);
                }}
                className="rounded-full border border-[#dfd3c0] bg-[var(--site-cream)] px-3 py-1 text-[11px] font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-ink)] hover:bg-[var(--site-yellow)]"
              >
                + Insert {activeTypeMeta.label} template
              </button>
            </div>
            {restoredAt && !editId ? (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                <span>Your unfinished draft from {timeAgo(new Date(restoredAt).toISOString())} was restored.</span>
                <span className="flex items-center gap-3">
                  <button type="button" onClick={() => setRestoredAt(null)} className="font-extrabold hover:underline">
                    Keep writing
                  </button>
                  <button type="button" onClick={discardDraft} className="font-extrabold text-[var(--site-primary)] hover:underline">
                    Discard draft
                  </button>
                </span>
              </div>
            ) : null}
            <ForumRichEditor
              ref={editorRef}
              value={content}
              videos={videos}
              imageCount={images.length}
              maxLength={MAX_BODY}
              onChange={setContent}
              onImageUploaded={(url) => setImages((cur) => (cur.includes(url) ? cur : [...cur, url]))}
              onImageRemoved={(url) => setImages((cur) => cur.filter((u) => u !== url))}
              onVideoAdded={(v) =>
                setVideos((cur) => (cur.some((x) => x.provider === v.provider && x.video_id === v.video_id) ? cur : [...cur, v]))
              }
              onVideoRemoved={removeVideoByKey}
              onSubmitShortcut={() => void submit()}
            />
          </div>

          {/* 5. Photos & Direct Drag-and-Drop Tray */}
          <div className="rounded-xl border border-[#ece2d3] bg-[#fffcf7] p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="text-sm font-extrabold text-[var(--site-ink)]">Photos</span>
              <span className="text-[11px] text-[var(--site-muted)]">Up to 8 photos · drag any photo into the editor above or click &ldquo;Insert in text&rdquo;</span>
            </div>
            <ForumImagePicker
              images={images}
              onChange={setImages}
              onInsertInline={(src) => {
                editorRef.current?.insertImage(src);
                toast.success('Photo added to post');
              }}
            />
          </div>

          {/* 6. YouTube Video Links */}
          <div className="rounded-xl border border-[#ece2d3] bg-[#fffcf7] p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="text-sm font-extrabold text-[var(--site-ink)]">YouTube Video (Cover Thumbnail)</span>
              <span className="text-[11px] text-[var(--site-muted)]">YouTube only · drag card into post or click Insert</span>
            </div>
            <ForumVideoPicker
              videos={videos}
              onChange={setVideos}
              onInsertInline={(v) => {
                editorRef.current?.insertVideo(v);
                toast.success('YouTube video added to post');
              }}
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-[#efe5d4] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--site-muted)]">
              New topics are reviewed by a Kavten moderator before appearing publicly.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submit()}
              className="inline-flex items-center justify-center rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-6 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_var(--site-ink)] transition hover:-translate-y-0.5 hover:bg-[#b5141a] disabled:opacity-50"
            >
              {saving ? 'Saving…' : editId ? 'Save changes' : 'Publish topic'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
