'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { ArrowRightIcon, ArrowUpTrayIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import AccountShell from '@/components/account/AccountShell';
import { StatusPill, timeAgo } from '@/components/forum/ForumUI';
import { CustomerService, DEFAULT_AVATARS } from '@/services/customer.service';
import { ForumService, forumTopicPath, type ForumPost } from '@/services/forum.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

function CommunityProfileInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { href } = usePublicI18n();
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
    if (!isAuthenticated) return;
    CustomerService.getProfile()
      .then((c) => {
        updateCustomer(c);
        setDisplayName(c.display_name || '');
        setAvatar(c.avatar_url || DEFAULT_AVATARS[0]);
        setBio(c.bio || '');
      })
      .catch(() => undefined);
    ForumService.myPosts().then(setMyPosts).catch(() => undefined);
  }, [isAuthenticated, updateCustomer]);

  // Debounced availability check.
  useEffect(() => {
    const name = displayName.trim();
    if (!name || name === (customer?.display_name || '')) {
      setNameState(null);
      return;
    }
    const timer = window.setTimeout(() => {
      CustomerService.checkDisplayName(name)
        .then((r) => setNameState({ ok: r.available, msg: r.available ? 'Available' : r.message || 'Not available' }))
        .catch(() => setNameState(null));
    }, 400);
    return () => window.clearTimeout(timer);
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
      const updated = await CustomerService.updateCommunityProfile({
        display_name: displayName.trim(),
        avatar_url: avatar,
        bio,
      });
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
    <AccountShell
      active="community"
      title="Community Profile"
      subtitle="How other engine builders see you in the Kavten Forum. Your email and real name are never shared publicly."
    >
      <section className="space-y-6 rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <img
            src={avatar || DEFAULT_AVATARS[0]}
            alt="Your community avatar"
            className="h-20 w-20 shrink-0 rounded-full border-2 border-[#dfd2be] bg-[#faf5ec] object-cover"
          />
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              hidden
              onChange={(e) => void upload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-[11px] border border-[#dfd2be] bg-[#faf5ec] px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] transition-colors hover:border-[var(--site-ink)] hover:bg-white disabled:opacity-50"
            >
              <ArrowUpTrayIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
              <span>{uploading ? 'Uploading…' : 'Upload a photo'}</span>
            </button>
            <p className="mt-1.5 text-xs text-[var(--site-muted)]">
              JPG, PNG, GIF or WebP up to 5 MB. Automatically cropped to a square.
            </p>
          </div>
        </div>

        <div>
          <span className="block text-xs font-bold text-[var(--site-ink)]">Or pick a workshop avatar</span>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {[...(uploadedAvatar ? [uploadedAvatar] : []), ...DEFAULT_AVATARS].map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setAvatar(src)}
                aria-label="Choose avatar"
                aria-pressed={avatar === src}
                className={`rounded-full p-0.5 transition-all ${
                  avatar === src
                    ? 'ring-2 ring-[var(--site-primary)] ring-offset-2'
                    : 'ring-1 ring-[#e2d5c1] hover:ring-[var(--site-ink)]/50'
                }`}
              >
                <img src={src} alt="" className="h-11 w-11 rounded-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label htmlFor="dn" className="block text-xs font-bold text-[var(--site-ink)]">
              Display Name
            </label>
            <input
              id="dn"
              value={displayName}
              maxLength={30}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. SteamWorkshop42"
              className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3.5 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
            />
            <p
              className={`mt-1.5 text-xs ${
                nameState ? (nameState.ok ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-600') : 'text-[var(--site-muted)]'
              }`}
            >
              {nameState ? (
                <span className="inline-flex items-center gap-1">
                  {nameState.ok ? <CheckCircleIcon className="h-4 w-4" aria-hidden="true" /> : null}
                  {nameState.msg}
                </span>
              ) : (
                '3–30 characters: letters, numbers, spaces, dot, dash or underscore.'
              )}
            </p>
          </div>

          <div>
            <label htmlFor="bio" className="block text-xs font-bold text-[var(--site-ink)]">
              About You <span className="font-normal text-[var(--site-muted)]">(optional)</span>
            </label>
            <textarea
              id="bio"
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What engines do you build, tune, or collect?"
              className="mt-1.5 w-full rounded-[11px] border border-[#dfd2be] bg-[#faf6ef] px-3.5 py-2.5 text-sm text-[var(--site-ink)] focus:border-[var(--site-ink)] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-[#f1e8d9] pt-4">
          <button
            type="button"
            disabled={saving || (nameState !== null && !nameState.ok)}
            onClick={() => void save()}
            className="inline-flex items-center rounded-[11px] bg-[var(--site-primary)] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--site-primary-strong)] disabled:opacity-50 sm:text-sm"
          >
            {saving ? 'Saving…' : 'Save Community Profile'}
          </button>
        </div>
      </section>

      {/* My Forum Topics */}
      <section className="rounded-[16px] border border-[#e5d9c6] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)] sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="kv-display text-base font-extrabold text-[var(--site-ink)]">My Forum Topics</h3>
            <p className="text-xs text-[var(--site-muted)]">Discussions and build logs you have started</p>
          </div>
          <Link
            href={href('/forum/new')}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--site-primary)] hover:underline sm:text-sm"
          >
            <span>Start a topic</span>
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {myPosts.length === 0 ? (
          <div className="mt-4 rounded-[12px] border border-dashed border-[#dfd2be] bg-[#fdfaf5] p-6 text-center">
            <p className="text-sm font-bold text-[var(--site-ink)]">No forum topics yet</p>
            <p className="mt-1 text-xs text-[var(--site-muted)]">
              Introduce your workbench or ask a question in the Kavten Builders Community.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#f1e8d9]">
            {myPosts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <Link
                    href={href(forumTopicPath(p))}
                    className="block truncate text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)]"
                  >
                    {p.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--site-muted)]">
                    {timeAgo(p.created_at)} · {p.reply_count} replies · {p.like_count} likes
                  </p>
                  {p.status === 'rejected' && p.reject_reason ? (
                    <p className="mt-1 text-xs font-semibold text-rose-600">
                      Moderator note: {p.reject_reason}
                    </p>
                  ) : null}
                </div>
                <StatusPill status={p.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </AccountShell>
  );
}

export default function CommunityProfilePage() {
  return (
    <Suspense fallback={null}>
      <CommunityProfileInner />
    </Suspense>
  );
}
