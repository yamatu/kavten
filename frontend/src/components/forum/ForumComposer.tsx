'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import Layout from '@/components/layout/Layout';
import { ForumImagePicker } from '@/components/forum/ForumUI';
import { ForumService, forumTopicPath, type ForumCategory } from '@/services/forum.service';
import { useCustomer } from '@/store/customer.store';

export default function ForumComposer() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = Number(params?.get('edit') || 0) || null;
  const presetProduct = Number(params?.get('product') || 0) || null;
  const presetCategory = params?.get('category') || '';
  const { isAuthenticated, customer } = useCustomer();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [productId, setProductId] = useState<number | null>(presetProduct);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(`/login?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [isAuthenticated, router]);

  useEffect(() => {
    ForumService.categories()
      .then((cats) => {
        setCategories(cats);
        const preset = cats.find((c) => c.slug === presetCategory);
        setCategoryId((cur) => cur || preset?.id || cats.find((c) => c.slug === 'help')?.id || cats[0]?.id || 0);
      })
      .catch(() => undefined);
  }, [presetCategory]);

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
        setTitle(post.title);
        setContent(post.content);
        setImages(post.image_list || []);
        setProductId(post.product_id || null);
      })
      .catch(() => router.replace('/forum'));
  }, [editId, isAuthenticated, router]);

  const submit = async () => {
    if (title.trim().length < 6) return toast.error('Title must be at least 6 characters');
    if (content.trim().length < 10) return toast.error('Please describe your topic (at least 10 characters)');
    if (!categoryId) return toast.error('Please choose a category');
    setSaving(true);
    try {
      const input = { category_id: categoryId, title, content, images, product_id: productId };
      if (editId) {
        const { status } = await ForumService.updatePost(editId, input);
        toast.success(status === 'pending' ? 'Saved — your changes will appear after review.' : 'Topic updated');
        router.push(`/forum/${editId}`);
      } else {
        const { post, message } = await ForumService.createPost(input);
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

  return (
    <Layout>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link href="/forum" className="text-sm font-semibold text-slate-500 hover:text-[var(--site-primary)]">← Back to forum</Link>
        <h1 className="kv-display mt-2 text-3xl font-extrabold text-[var(--site-ink)]">{editId ? 'Edit topic' : 'Start a new topic'}</h1>
        <div className="mt-6 space-y-5 rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 sm:p-7">
          <div>
            <label htmlFor="cat" className="block text-sm font-bold text-slate-900">Category</label>
            <select id="cat" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className="mt-1 w-full rounded-lg border-2 border-slate-200 p-2.5 text-sm focus:border-[var(--site-ink)] focus:outline-none">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="title" className="block text-sm font-bold text-slate-900">Title</label>
            <input
              id="title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. My CISON V8 won't idle after break-in — carb settings?"
              className="mt-1 w-full rounded-lg border-2 border-slate-200 p-2.5 text-sm focus:border-[var(--site-ink)] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="body" className="block text-sm font-bold text-slate-900">Details</label>
            <textarea
              id="body"
              value={content}
              maxLength={20000}
              rows={10}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Describe your engine or build, what you tried, fuel/settings, and what happened. Photos help a lot!"
              className="mt-1 w-full rounded-lg border-2 border-slate-200 p-3 text-sm leading-6 focus:border-[var(--site-ink)] focus:outline-none"
            />
            <p className="mt-1 text-right text-xs text-slate-400">{content.length}/20000</p>
          </div>
          <div>
            <span className="mb-1 block text-sm font-bold text-slate-900">Photos</span>
            <ForumImagePicker images={images} onChange={setImages} />
          </div>
          {productId ? (
            <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              This topic will be linked to the product you came from.{' '}
              <button type="button" onClick={() => setProductId(null)} className="font-semibold text-red-600">Remove link</button>
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">New topics are reviewed by a moderator before they become public.</p>
            <button type="button" disabled={saving} onClick={() => void submit()} className="kv-btn kv-btn-red">
              {saving ? 'Saving…' : editId ? 'Save changes' : 'Publish topic'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
