'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { ArrowUpTrayIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import Layout from '@/components/layout/Layout';
import { StatusPill, timeAgo } from '@/components/forum/ForumUI';
import { CustomerService, DEFAULT_AVATARS } from '@/services/customer.service';
import { ForumService, forumTopicPath, type ForumPost } from '@/services/forum.service';
import { useCustomer } from '@/store/customer.store';

function CommunityProfileInner() {
  const router = useRouter();
  const params = useSearchParams();
  const returnUrl = params?.get('returnUrl') || '';
  const { customer, isAuthenticated, updateCustomer } = useCustomer();
  const [displayName, setDisplayName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [bio, setBio] = useState('');
  const [nameState, setNameState] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [myPosts, setMyPosts] = useState<ForumPost[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login?returnUrl=/account/community');
      return;
    }
    CustomerService.getProfile()
      .then((c) => {
        updateCustomer(c);
        setDisplayName(c.display_name || '');
        setAvatar(c.avatar_url || DEFAULT_AVATARS[0]);
        setBio(c.bio || '');
      })
      .catch(() => undefined);
    ForumService.myPosts().then(setMyPosts).catch(() => undefined);
  }, [isAuthenticated, router, updateCustomer]);

  // Debounced availability check.
  useEffect(() => {
    const name = displayName.trim();
    if (!name || name === (customer?.display_name || '')) {
      setNameState(null);
      return;
    }
    const t = window.setTimeout(() => {
      CustomerService.checkDisplayName(name)
        .then((r) => setNameState({ ok: r.available, msg: r.available ? 'Available' : r.message || 'Not available' }))
        .catch(() => setNameState(null));
    }, 400);
    return () => window.clearTimeout(t);
  }, [displayName, customer?.display_name]);

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Avatar must be smaller than 5 MB');
      return;
    }
    setUploading(true);
    try {
      const url = await CustomerService.uploadAvatar(file);
      setAvatar(url);
      if (customer) updateCustomer({ ...customer, avatar_url: url });
      toast.success('Avatar uploaded');
    } catch {
      // handled by API layer
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await CustomerService.updateCommunityProfile({ display_name: displayName.trim(), avatar_url: avatar, bio });
      updateCustomer(updated);
      toast.success('Community profile saved');
      if (returnUrl.startsWith('/')) router.push(returnUrl);
    } catch {
      // handled by API layer
    } finally {
      setSaving(false);
    }
  };

  const uploadedAvatar = avatar && !DEFAULT_AVATARS.includes(avatar) ? avatar : '';

  return (
    <Layout>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link href="/account" className="text-sm font-semibold text-slate-500 hover:text-[var(--site-primary)]">← My account</Link>
        <h1 className="kv-display mt-2 text-3xl font-extrabold text-[var(--site-ink)]">Community profile</h1>
        <p className="mt-1 text-sm text-slate-600">This is how other makers see you in the forum. Your e-mail and real name are never shown.</p>

        <div className="mt-6 space-y-6 rounded-2xl border-2 border-[var(--site-ink)] bg-white p-5 sm:p-7">
          <div className="flex items-center gap-4">
            <img src={avatar || DEFAULT_AVATARS[0]} alt="Your avatar" className="h-20 w-20 rounded-full border-2 border-[var(--site-ink)] object-cover" />
            <div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={(e) => void upload(e.target.files?.[0])} />
              <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border-2 border-slate-300 px-3 py-2 text-sm font-semibold hover:border-[var(--site-ink)] disabled:opacity-50">
                <ArrowUpTrayIcon className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload a photo'}
              </button>
              <p className="mt-1 text-xs text-slate-500">JPG, PNG, GIF or WebP up to 5 MB. It is cropped to a square.</p>
            </div>
          </div>

          <div>
            <span className="block text-sm font-bold text-slate-900">Or pick a default avatar</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...(uploadedAvatar ? [uploadedAvatar] : []), ...DEFAULT_AVATARS].map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setAvatar(src)}
                  aria-label="Choose avatar"
                  aria-pressed={avatar === src}
                  className={`rounded-full p-0.5 ${avatar === src ? 'ring-4 ring-[var(--site-primary)]' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
                >
                  <img src={src} alt="" className="h-12 w-12 rounded-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="dn" className="block text-sm font-bold text-slate-900">Display name</label>
            <input
              id="dn"
              value={displayName}
              maxLength={30}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. SteamWorkshop42"
              className="mt-1 w-full rounded-lg border-2 border-slate-200 p-2.5 text-sm focus:border-[var(--site-ink)] focus:outline-none"
            />
            <p className={`mt-1 text-xs ${nameState ? (nameState.ok ? 'text-emerald-700' : 'text-red-600') : 'text-slate-500'}`}>
              {nameState ? (
                <span className="inline-flex items-center gap-1">{nameState.ok ? <CheckCircleIcon className="h-4 w-4" /> : null}{nameState.msg}</span>
              ) : (
                '3-30 characters: letters, numbers, spaces, dot, dash or underscore.'
              )}
            </p>
          </div>

          <div>
            <label htmlFor="bio" className="block text-sm font-bold text-slate-900">About you <span className="font-normal text-slate-500">(optional)</span></label>
            <textarea id="bio" rows={3} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="What do you build or collect?" className="mt-1 w-full rounded-lg border-2 border-slate-200 p-2.5 text-sm focus:border-[var(--site-ink)] focus:outline-none" />
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="button" disabled={saving || (nameState !== null && !nameState.ok)} onClick={() => void save()} className="kv-btn kv-btn-red disabled:opacity-50">
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </div>

        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">My topics</h2>
            <Link href="/forum/new" className="text-sm font-bold text-[var(--site-primary)]">Start a topic →</Link>
          </div>
          {myPosts.length === 0 ? (
            <p className="mt-3 rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">You have not posted yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border-2 border-slate-200 bg-white">
              {myPosts.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <Link href={forumTopicPath(p)} className="block truncate font-semibold text-slate-900 hover:text-[var(--site-primary)]">{p.title}</Link>
                    <p className="text-xs text-slate-500">{timeAgo(p.created_at)} · {p.reply_count} replies · {p.like_count} likes</p>
                    {p.status === 'rejected' && p.reject_reason ? <p className="mt-1 text-xs text-red-600">Moderator note: {p.reject_reason}</p> : null}
                  </div>
                  <StatusPill status={p.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Layout>
  );
}

export default function CommunityProfilePage() {
  return (
    <Suspense fallback={null}>
      <CommunityProfileInner />
    </Suspense>
  );
}
