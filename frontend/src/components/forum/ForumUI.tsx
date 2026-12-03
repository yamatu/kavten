'use client';

import { Fragment, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-hot-toast';
import { PhotoIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { ForumService, type ForumAuthor } from '@/services/forum.service';

export function ForumAvatar({ author, size = 40 }: { author: Pick<ForumAuthor, 'display_name' | 'avatar_url'>; size?: number }) {
  return (
    <img
      src={author.avatar_url || '/images/avatars/default-1.svg'}
      alt={`${author.display_name} avatar`}
      width={size}
      height={size}
      loading="lazy"
      className="shrink-0 rounded-full border-2 border-[var(--site-ink)]/80 bg-white object-cover"
      style={{ width: size, height: size }}
    />
  );
}

export function AuthorBadge({ author }: { author: ForumAuthor }) {
  if (author.type !== 'staff') return null;
  return <span className="rounded-full bg-[var(--site-primary)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Staff</span>;
}

const URL_RE = /(https?:\/\/[^\s<>"')\]]+)/g;

function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const href = m[0].replace(/[.,;:!?]+$/, '');
    out.push(
      <a key={`${idx}-${href}`} href={href} target="_blank" rel="nofollow ugc noopener noreferrer" className="break-all font-semibold text-[var(--site-primary)] underline">
        {href}
      </a>
    );
    last = idx + href.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders member text safely: no HTML, paragraphs + line breaks + nofollow links. */
export function ForumContent({ text, images }: { text: string; images?: string[] }) {
  const paragraphs = (text || '').split(/\n{2,}/).filter((p) => p.trim());
  return (
    <div className="space-y-3 text-[15px] leading-7 text-slate-800">
      {paragraphs.map((p, i) => (
        <p key={i} className="whitespace-pre-line break-words">
          {p.split('\n').map((line, j, arr) => (
            <Fragment key={j}>
              {linkify(line)}
              {j < arr.length - 1 ? <br /> : null}
            </Fragment>
          ))}
        </p>
      ))}
      {images && images.length > 0 ? (
        <div className={`grid gap-2 ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {images.map((src) => (
            <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              <img src={src} alt="Image attached by a community member" loading="lazy" className={`w-full object-cover ${images.length === 1 ? 'max-h-[520px] object-contain' : 'aspect-square'}`} />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(diff)) return '';
  if (diff < 60) return 'just now';
  const units: Array<[number, string]> = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [sec, name] of units) {
    if (diff >= sec) {
      const n = Math.floor(diff / sec);
      return `${n} ${name}${n > 1 ? 's' : ''} ago`;
    }
  }
  return '';
}

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800 border-amber-300',
    approved: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    rejected: 'bg-red-100 text-red-800 border-red-300',
    hidden: 'bg-slate-200 text-slate-700 border-slate-300',
  };
  const label: Record<string, string> = { pending: 'Awaiting review', approved: 'Published', rejected: 'Not approved', hidden: 'Hidden' };
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${styles[status] || styles.hidden}`}>{label[status] || status}</span>;
}

/** Image attach control; uploads immediately and returns server URLs. */
export function ForumImagePicker({ images, onChange, max = 8 }: { images: string[]; onChange: (next: string[]) => void; max?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = max - images.length;
    if (room <= 0) {
      toast.error(`You can attach up to ${max} images`);
      return;
    }
    setBusy(true);
    const added: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, room)) {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`${file.name} is larger than 10 MB`);
          continue;
        }
        added.push(await ForumService.uploadImage(file));
      }
    } catch {
      // API layer already shows the server message
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
      if (added.length) onChange([...images, ...added]);
    }
  };

  return (
    <div>
      {images.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {images.map((src) => (
            <div key={src} className="relative h-20 w-20 overflow-hidden rounded-lg border border-slate-300">
              <img src={src} alt="Attachment preview" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(images.filter((x) => x !== src))}
                className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"
                aria-label="Remove image"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple hidden onChange={(e) => void pick(e.target.files)} />
      <button
        type="button"
        disabled={busy || images.length >= max}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:border-[var(--site-primary)] hover:text-[var(--site-primary)] disabled:opacity-50"
      >
        <PhotoIcon className="h-5 w-5" />
        {busy ? 'Uploading…' : `Add photos (${images.length}/${max})`}
      </button>
    </div>
  );
}
