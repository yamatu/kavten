'use client';

import { Fragment, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-hot-toast';
import {
  PhotoIcon,
  PlayIcon,
  PlusCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  ForumService,
  type ForumAuthor,
  type ForumPostType,
  type ForumVideo,
} from '@/services/forum.service';

export function ForumAvatar({
  author,
  size = 40,
}: {
  author: Pick<ForumAuthor, 'display_name' | 'avatar_url'>;
  size?: number;
}) {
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
  return (
    <span className="rounded-full bg-[var(--site-primary)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
      Kavten Team
    </span>
  );
}

export function PostTypePill({ type }: { type?: ForumPostType | string }) {
  switch (type) {
    case 'showcase':
      return (
        <span className="inline-flex items-center rounded-full border border-[#e3c363] bg-[#fff4cf] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7a4b00]">
          Build Showcase
        </span>
      );
    case 'question':
      return (
        <span className="inline-flex items-center rounded-full border border-[#99d5cf] bg-[#ecfdf9] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0f5c55]">
          Help &amp; Question
        </span>
      );
    case 'guide':
      return (
        <span className="inline-flex items-center rounded-full border border-[#a7e3bc] bg-[#f0fdf4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#166534]">
          Workshop Guide
        </span>
      );
    default:
      return null;
  }
}

export function ForumVideoCard({ video }: { video: ForumVideo }) {
  const [playing, setPlaying] = useState(false);

  const providerLabel = 'YouTube';

  if (playing && video.embed_url) {
    return (
      <div className="my-3 overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-black shadow-[4px_4px_0_var(--site-ink)]">
        <div className="relative aspect-video w-full">
          <iframe
            src={video.embed_url}
            title={video.title || `${providerLabel} video`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
        <div className="flex items-center justify-between gap-3 bg-[#1f1b18] px-4 py-2 text-xs text-white/90">
          <span className="truncate font-semibold">{video.title || providerLabel}</span>
          <a
            href={video.url}
            target="_blank"
            rel="nofollow ugc noopener noreferrer"
            className="shrink-0 font-bold text-[var(--site-yellow)] hover:underline"
          >
            Watch on {providerLabel} ↗
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-[#1f1b18] shadow-[4px_4px_0_var(--site-ink)] transition-transform duration-200 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => setPlaying(true)}
        className="group relative block aspect-video w-full overflow-hidden text-left"
        aria-label={`Play ${video.title || providerLabel}`}
      >
        {video.thumbnail_url ? (
          <img
            src={video.thumbnail_url}
            alt={video.title || `${providerLabel} cover`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2a2420] to-[#13100e]">
            <span className="text-sm font-extrabold uppercase tracking-widest text-white/60">
              {providerLabel} Video
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10 transition-colors group-hover:from-black/65" />
        <span className="absolute left-3.5 top-3.5 rounded-full border border-white/25 bg-black/70 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white backdrop-blur-sm">
          {providerLabel}
        </span>
        <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[var(--site-primary)] text-white shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-110">
          <PlayIcon className="ml-0.5 h-7 w-7 fill-current" />
        </span>
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="line-clamp-1 text-sm font-extrabold text-white drop-shadow">
            {video.title || `Watch ${providerLabel} Video`}
          </p>
          <p className="mt-0.5 text-xs font-medium text-white/75">Click to play video</p>
        </div>
      </button>
    </div>
  );
}

const INLINE_TOKEN_RE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|https?:\/\/[^\s<>"')\]]+)/g;
const INLINE_IMAGE_LINE_RE = /^!\[([^\]]*)\]\((\/uploads\/(?:forum|media)\/[^\s)]+)\)$/;
const INLINE_VIDEO_LINE_RE = /^\[video:(youtube):([A-Za-z0-9_-]+)\]$/;
const INLINE_OL_LINE_RE = /^(\d{1,3})[.)]\s+/;

function renderInlineFormatted(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_TOKEN_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const token = m[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      out.push(
        <strong key={`b-${idx}`} className="font-extrabold text-[var(--site-ink)]">
          {token.slice(2, -2)}
        </strong>
      );
      last = idx + token.length;
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      out.push(
        <em key={`i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
      last = idx + token.length;
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      out.push(
        <code
          key={`c-${idx}`}
          className="rounded-md border border-[#e6dccd] bg-[var(--site-cream)] px-1.5 py-0.5 font-mono text-[13px] font-semibold text-[var(--site-ink)]"
        >
          {token.slice(1, -1)}
        </code>
      );
      last = idx + token.length;
    } else {
      const href = token.replace(/[.,;:!?]+$/, '');
      out.push(
        <a
          key={`u-${idx}-${href}`}
          href={href}
          target="_blank"
          rel="nofollow ugc noopener noreferrer"
          className="break-all font-semibold text-[var(--site-primary)] underline underline-offset-2"
        >
          {href}
        </a>
      );
      last = idx + href.length;
    }
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * Renders safe rich forum content: headings (## / ###), bold/italic/code,
 * quotes, bullet lists, inline positioned images, and inline/attached video covers.
 * Never interprets raw HTML.
 */
export function ForumContent({
  text,
  images = [],
  videos = [],
}: {
  text: string;
  images?: string[];
  videos?: ForumVideo[];
}) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const inlineImageUrls = new Set<string>();
  const inlineVideoKeys = new Set<string>();
  const videoLookup = new Map<string, ForumVideo>();
  for (const v of videos) {
    videoLookup.set(`${v.provider}:${v.video_id}`, v);
  }

  const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-t border-dashed border-[#e2d6c4]" />);
      i++;
      continue;
    }

    // Inline photo placed at custom cursor position
    const imgMatch = INLINE_IMAGE_LINE_RE.exec(trimmed);
    if (imgMatch) {
      const caption = imgMatch[1].trim();
      const src = imgMatch[2];
      inlineImageUrls.add(src);
      blocks.push(
        <figure
          key={`img-${i}`}
          className="my-4 overflow-hidden rounded-2xl border-2 border-[#e3d7c6] bg-[var(--site-cream)]/60"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(src)}
            className="block w-full cursor-zoom-in overflow-hidden bg-white"
          >
            <img
              src={src}
              alt={caption || 'Community member photo'}
              loading="lazy"
              className="mx-auto max-h-[540px] w-full object-contain"
            />
          </button>
          {caption ? (
            <figcaption className="border-t border-[#ece2d3] px-3.5 py-2 text-center text-xs font-medium text-[var(--site-muted)]">
              {caption}
            </figcaption>
          ) : null}
        </figure>
      );
      i++;
      continue;
    }

    // Inline video placed at custom cursor position
    const vidMatch = INLINE_VIDEO_LINE_RE.exec(trimmed);
    if (vidMatch) {
      const provider = vidMatch[1];
      const vidId = vidMatch[2];
      const key = `${provider}:${vidId}`;
      inlineVideoKeys.add(key);
      const video: ForumVideo = videoLookup.get(key) || {
        provider,
        video_id: vidId,
        url:
          provider === 'youtube'
            ? `https://www.youtube.com/watch?v=${vidId}`
            : provider === 'vimeo'
              ? `https://vimeo.com/${vidId}`
              : `https://www.bilibili.com/video/${vidId}`,
        title: `${provider.toUpperCase()} Video`,
        thumbnail_url: provider === 'youtube' ? `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg` : '',
        embed_url:
          provider === 'youtube'
            ? `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=1&rel=0`
            : provider === 'vimeo'
              ? `https://player.vimeo.com/video/${vidId}?autoplay=1`
              : `https://player.bilibili.com/player.html?bvid=${vidId}&high_quality=1&autoplay=1`,
      };
      blocks.push(<ForumVideoCard key={`vid-${i}`} video={video} />);
      i++;
      continue;
    }

    // Headings (text sizing!)
    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h2 key={`h2-${i}`} className="kv-display mt-5 text-xl font-extrabold leading-snug text-[var(--site-ink)] sm:text-2xl">
          {renderInlineFormatted(trimmed.slice(3).trim())}
        </h2>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h3 key={`h3-${i}`} className="kv-display mt-4 text-lg font-extrabold leading-snug text-[var(--site-ink)]">
          {renderInlineFormatted(trimmed.slice(4).trim())}
        </h3>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('#### ')) {
      blocks.push(
        <h4 key={`h4-${i}`} className="mt-3 text-base font-extrabold text-[var(--site-ink)]">
          {renderInlineFormatted(trimmed.slice(5).trim())}
        </h4>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 rounded-r-xl border-l-4 border-[var(--site-primary)] bg-[var(--site-cream)] px-4 py-3 text-sm leading-relaxed text-[var(--site-ink)]/90"
        >
          {quoteLines.map((ql, qIdx) => (
            <Fragment key={qIdx}>
              {renderInlineFormatted(ql)}
              {qIdx < quoteLines.length - 1 ? <br /> : null}
            </Fragment>
          ))}
        </blockquote>
      );
      continue;
    }

    // Numbered list
    const olStart = INLINE_OL_LINE_RE.exec(trimmed);
    if (olStart) {
      const olItems: string[] = [];
      while (i < lines.length && INLINE_OL_LINE_RE.test(lines[i].trim())) {
        olItems.push(lines[i].trim().replace(INLINE_OL_LINE_RE, ''));
        i++;
      }
      const startAt = Number(olStart[1]) || 1;
      blocks.push(
        <ol
          key={`ol-${i}`}
          start={startAt > 1 ? startAt : undefined}
          className="my-2 list-decimal space-y-1.5 pl-6 text-[15px] leading-7 text-slate-800 marker:font-extrabold marker:text-[var(--site-primary)]"
        >
          {olItems.map((li, idx) => (
            <li key={idx} className="pl-1">{renderInlineFormatted(li)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-slate-800">
          {listItems.map((li, idx) => (
            <li key={idx}>{renderInlineFormatted(li)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Normal paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        !t ||
        /^-{3,}$/.test(t) ||
        t.startsWith('## ') ||
        t.startsWith('### ') ||
        t.startsWith('#### ') ||
        t.startsWith('> ') ||
        /^[-*•]\s+/.test(t) ||
        INLINE_OL_LINE_RE.test(t) ||
        INLINE_IMAGE_LINE_RE.test(t) ||
        INLINE_VIDEO_LINE_RE.test(t)
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="whitespace-pre-line break-words text-[15px] leading-7 text-slate-800">
          {paraLines.map((pl, pIdx) => (
            <Fragment key={pIdx}>
              {renderInlineFormatted(pl)}
              {pIdx < paraLines.length - 1 ? <br /> : null}
            </Fragment>
          ))}
        </p>
      );
    }
  }

  const remainingImages = (images || []).filter((src) => !inlineImageUrls.has(src));
  const remainingVideos = (videos || []).filter((v) => !inlineVideoKeys.has(`${v.provider}:${v.video_id}`));

  return (
    <div className="space-y-3">
      {blocks}

      {remainingVideos.length > 0 ? (
        <div className="space-y-3 pt-1">
          {remainingVideos.map((v) => (
            <ForumVideoCard key={`${v.provider}:${v.video_id}`} video={v} />
          ))}
        </div>
      ) : null}

      {remainingImages.length > 0 ? (
        <div
          className={`grid gap-3 pt-2 ${
            remainingImages.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'
          }`}
        >
          {remainingImages.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setLightboxSrc(src)}
              className="group block cursor-zoom-in overflow-hidden rounded-xl border-2 border-[#e3d7c6] bg-[var(--site-cream)] transition-colors hover:border-[var(--site-ink)]"
            >
              <img
                src={src}
                alt="Image attached by a community member"
                loading="lazy"
                className={`w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] ${
                  remainingImages.length === 1 ? 'max-h-[520px] object-contain bg-white' : 'aspect-square'
                }`}
              />
            </button>
          ))}
        </div>
      ) : null}

      {lightboxSrc ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Close image preview"
            className="absolute right-4 top-4 rounded-full border-2 border-white/30 bg-black/70 p-2 text-white hover:bg-black"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full size preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl border-2 border-white/20 object-contain shadow-2xl"
          />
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
  const units: Array<[number, string]> = [
    [31536000, 'year'],
    [2592000, 'month'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
  ];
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
  const label: Record<string, string> = {
    pending: 'Awaiting review',
    approved: 'Published',
    rejected: 'Not approved',
    hidden: 'Hidden',
  };
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${styles[status] || styles.hidden}`}>
      {label[status] || status}
    </span>
  );
}

/**
 * Image attach control; uploads immediately, returns server URLs,
 * and optionally lets the author insert any photo directly at the cursor in the post body.
 */
export function ForumImagePicker({
  images,
  onChange,
  onInsertInline,
  max = 8,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  onInsertInline?: (src: string) => void;
  max?: number;
}) {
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
        <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {images.map((src, idx) => (
            <div
              key={src}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-kavten-image', src);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              title="Drag directly into your post or click Insert"
              className="group relative cursor-grab overflow-hidden rounded-xl border-2 border-[#dfd3c0] bg-white transition hover:border-[var(--site-primary)] active:cursor-grabbing"
            >
              <img src={src} alt={`Attachment ${idx + 1}`} className="h-24 w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(images.filter((x) => x !== src))}
                className="absolute right-1.5 top-1.5 rounded-full bg-black/75 p-1 text-white transition hover:bg-[var(--site-primary)]"
                aria-label="Remove image"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
              {onInsertInline ? (
                <button
                  type="button"
                  onClick={() => onInsertInline(src)}
                  className="flex w-full items-center justify-center gap-1 border-t border-[#ece2d3] bg-[var(--site-cream)] px-2 py-1.5 text-[11px] font-extrabold text-[var(--site-ink)] transition hover:bg-[var(--site-yellow)]"
                >
                  <PlusCircleIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                  Insert in text
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple
        hidden
        onChange={(e) => void pick(e.target.files)}
      />
      <button
        type="button"
        disabled={busy || images.length >= max}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-[#cbbba4] bg-[var(--site-cream)]/60 px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:border-[var(--site-primary)] hover:bg-white hover:text-[var(--site-primary)] disabled:opacity-50"
      >
        <PhotoIcon className="h-4.5 w-4.5" />
        {busy ? 'Uploading photos…' : `Upload photos (${images.length}/${max})`}
      </button>
    </div>
  );
}
