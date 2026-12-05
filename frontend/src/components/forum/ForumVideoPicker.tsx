'use client';

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { PlayCircleIcon, PlusCircleIcon, VideoCameraIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { ForumService, type ForumVideo } from '@/services/forum.service';

interface ForumVideoPickerProps {
  videos: ForumVideo[];
  onChange: (next: ForumVideo[]) => void;
  onInsertInline?: (video: ForumVideo) => void;
  max?: number;
}

export default function ForumVideoPicker({
  videos,
  onChange,
  onInsertInline,
  max = 4,
}: ForumVideoPickerProps) {
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAdd = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (videos.length >= max) {
      toast.error(`You can attach up to ${max} videos`);
      return;
    }
    setLoading(true);
    try {
      const resolved = await ForumService.videoPreview(trimmed);
      const dup = videos.some((v) => v.provider === resolved.provider && v.video_id === resolved.video_id);
      if (dup) {
        toast.error('This video is already added');
        return;
      }
      onChange([...videos, resolved]);
      setUrlInput('');
      toast.success('Video cover loaded');
    } catch {
      // API layer displays specific validation error
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <VideoCameraIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--site-primary)]" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAdd();
              }
            }}
            placeholder="Paste a YouTube video link (youtube.com or youtu.be)..."
            disabled={loading || videos.length >= max}
            className="w-full rounded-xl border-2 border-[#dfd3c0] bg-white py-2 pl-9 pr-3 text-sm text-[var(--site-ink)] placeholder:text-slate-400 focus:border-[var(--site-ink)] focus:outline-none disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          disabled={loading || !urlInput.trim() || videos.length >= max}
          onClick={() => void handleAdd()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--site-ink)] bg-[var(--site-cream)] px-4 py-2 text-xs font-extrabold text-[var(--site-ink)] transition hover:bg-[var(--site-yellow)] disabled:opacity-45"
        >
          {loading ? 'Loading cover…' : `Add video (${videos.length}/${max})`}
        </button>
      </div>
      <p className="text-[11px] text-[var(--site-muted)]">
        Upload your cold-start or run video to YouTube and paste the link here — we fetch the cover thumbnail automatically. You can also drag the video card into your post.
      </p>
      {videos.length > 0 ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {videos.map((v) => {
            const key = `${v.provider}:${v.video_id}`;
            return (
              <div
                key={key}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-kavten-video', JSON.stringify(v));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className="cursor-grab overflow-hidden rounded-xl border-2 border-[#dfd3c0] bg-white active:cursor-grabbing"
              >
                <div className="relative aspect-video bg-slate-900">
                  {v.thumbnail_url ? (
                    <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover" />
                  ) : null}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <PlayCircleIcon className="h-10 w-10 text-white drop-shadow" />
                  </div>
                  <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                    {v.provider}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange(videos.filter((x) => `${x.provider}:${x.video_id}` !== key))}
                    className="absolute right-2 top-2 rounded-full bg-black/75 p-1 text-white transition hover:bg-[var(--site-primary)]"
                    aria-label="Remove video"
                  >
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <p className="min-w-0 truncate text-xs font-bold text-[var(--site-ink)]">
                    {v.title || v.url}
                  </p>
                  {onInsertInline ? (
                    <button
                      type="button"
                      onClick={() => onInsertInline(v)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#dfd3c0] bg-[var(--site-cream)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--site-ink)] transition hover:bg-[var(--site-yellow)]"
                    >
                      <PlusCircleIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" />
                      Insert in text
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
