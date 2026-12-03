'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { ArrowDownIcon, ArrowUpIcon, ArrowUpTrayIcon, LinkIcon, PlayIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { apiClient } from '@/lib/api';
import { useAdminI18n } from '@/lib/admin-i18n';
import type { APIResponse, ProductVideo } from '@/types';

/** Client-side mirror of the backend link parser, used only for the live preview. */
function parseVideoLink(raw: string): { type: 'youtube' | 'vimeo'; id: string } | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  if (host === 'youtu.be') {
    const id = u.pathname.split('/')[1] || '';
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? { type: 'youtube', id } : null;
  }
  if (['youtube.com', 'youtube-nocookie.com', 'music.youtube.com'].includes(host)) {
    let id = u.pathname === '/watch' ? u.searchParams.get('v') || '' : '';
    for (const p of ['/embed/', '/shorts/', '/live/', '/v/']) {
      if (u.pathname.startsWith(p)) id = u.pathname.slice(p.length).split('/')[0];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? { type: 'youtube', id } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = u.pathname.split('/').find((s) => /^[0-9]{6,12}$/.test(s));
    return id ? { type: 'vimeo', id } : null;
  }
  return null;
}

function embedSrc(type: string, id?: string) {
  if (!id) return '';
  return type === 'vimeo'
    ? `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1`
    : `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
}

function MiniPlayer({ video, onClose }: { video: { type: string; url: string; video_id?: string }; onClose: () => void }) {
  return (
    <div className="relative w-full max-w-sm overflow-hidden rounded-md bg-black shadow-lg ring-1 ring-black/30">
      <button type="button" onClick={onClose} className="absolute right-1 top-1 z-10 rounded bg-black/60 p-1 text-white hover:bg-black/80" aria-label="close">
        <XMarkIcon className="h-4 w-4" />
      </button>
      <div className="aspect-video w-full">
        {video.type === 'file' ? (
          <video src={video.url} controls autoPlay playsInline className="h-full w-full" />
        ) : (
          <iframe
            src={embedSrc(video.type, video.video_id)}
            title="preview"
            className="h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
}

export default function ProductVideosEditor({ productId }: { productId: number }) {
  const { locale } = useAdminI18n();
  const L = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const [videos, setVideos] = useState<ProductVideo[]>([]);
  const [savedJSON, setSavedJSON] = useState('[]');
  const [link, setLink] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [previewLink, setPreviewLink] = useState(false);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => (link.trim() ? parseVideoLink(link) : null), [link]);
  const dirty = JSON.stringify(videos) !== savedJSON;

  const apply = (list: ProductVideo[]) => {
    setVideos(list);
    setSavedJSON(JSON.stringify(list));
  };

  const load = useCallback(async () => {
    const res = await apiClient.get<APIResponse<ProductVideo[]>>(`/admin/products/${productId}/videos`);
    const list = res.data.data || [];
    setVideos(list);
    setSavedJSON(JSON.stringify(list));
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const persist = async (next: ProductVideo[], okMsg?: string) => {
    setSaving(true);
    try {
      const res = await apiClient.put<APIResponse<ProductVideo[]>>(`/admin/products/${productId}/videos`, { videos: next });
      apply(res.data.data || []);
      toast.success(okMsg || L('视频已保存，商品页已刷新', 'Videos saved'));
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addLink = async () => {
    const url = link.trim();
    if (!url) return;
    if (!parsed) {
      toast.error(L('无法识别这个链接，请粘贴 YouTube 或 Vimeo 的视频地址', 'Not a YouTube / Vimeo video link'));
      return;
    }
    if (videos.some((v) => v.video_id === parsed.id)) {
      toast.error(L('这个视频已经添加过了', 'This video is already added'));
      return;
    }
    if (await persist([...videos, { type: parsed.type, url, title: linkTitle.trim() || undefined }], L('已添加视频', 'Video added'))) {
      setLink('');
      setLinkTitle('');
      setPreviewLink(false);
    }
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 95 * 1024 * 1024) {
      toast.error(L('网站经过 Cloudflare，单个文件需小于 100MB。长视频请先传到 YouTube，再粘贴链接。', 'Files must be under 100 MB (Cloudflare limit). Upload long videos to YouTube and paste the link.'));
      return;
    }
    const form = new FormData();
    form.append('file', file);
    setProgress(0);
    try {
      const res = await apiClient.post<APIResponse<{ url: string }>>('/admin/products/videos/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30 * 60 * 1000,
        onUploadProgress: (e) => setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : null),
      });
      const url = res.data.data?.url;
      if (url) await persist([...videos, { type: 'file', url, title: file.name.replace(/\.[^.]+$/, '') }], L('视频已上传', 'Video uploaded'));
    } catch {
      // toast via API layer
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const patch = (i: number, p: Partial<ProductVideo>) => setVideos((vs) => vs.map((v, j) => (j === i ? { ...v, ...p } : v)));
  const move = (i: number, d: number) =>
    setVideos((vs) => {
      const j = i + d;
      if (j < 0 || j >= vs.length) return vs;
      const next = [...vs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const remove = (i: number) => {
    if (!window.confirm(L('确定删除这个视频吗？', 'Remove this video?'))) return;
    setPlayingIdx(null);
    void persist(videos.filter((_, j) => j !== i), L('已删除视频', 'Video removed'));
  };

  return (
    <section id="product-videos-editor" className="scroll-mt-20 rounded-lg bg-white shadow">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
        <div>
          <h2 className="text-lg font-medium text-gray-900">{L('商品视频', 'Product videos')}</h2>
          <p className="text-sm text-gray-500">
            {L(
              '粘贴 YouTube / Vimeo 链接（推荐，长视频也没问题），或上传 100MB 以内的 MP4/WebM/MOV。商品页会内嵌播放，访客往下滚动时自动缩成小窗继续播放。第一个视频是主视频。',
              'Paste a YouTube / Vimeo link (recommended) or upload MP4/WebM/MOV under 100 MB. The product page embeds the player and keeps it playing in a mini window while scrolling. The first video is the main one.'
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={saving || !dirty}
          onClick={() => void persist(videos)}
          className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
        >
          {dirty ? L('保存标题/排序', 'Save titles & order') : L('已保存', 'Saved')}
        </button>
      </div>

      <div className="space-y-4 px-6 py-4">
        <div className="space-y-2 rounded-md border border-dashed border-gray-300 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <LinkIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setPreviewLink(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void addLink();
                  }
                }}
                placeholder="https://www.youtube.com/watch?v=…  /  https://youtu.be/…  /  YouTube Shorts  /  https://vimeo.com/…"
                className="w-full rounded-md border-gray-300 pl-8 text-sm"
              />
            </div>
            <input
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              placeholder={L('视频标题（可选，英文）', 'Title (optional)')}
              className="rounded-md border-gray-300 text-sm sm:w-56"
            />
            <button type="button" disabled={saving || !parsed} onClick={() => void addLink()} className="rounded-md bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-40">
              {L('添加链接', 'Add link')}
            </button>
          </div>
          {link.trim() && !parsed && <p className="text-xs text-red-600">{L('暂未识别出视频 ID，请检查链接', 'Could not read a video id from this link')}</p>}
          {parsed && (
            <div className="flex flex-wrap items-start gap-3">
              {previewLink ? (
                <MiniPlayer video={{ type: parsed.type, url: link, video_id: parsed.id }} onClose={() => setPreviewLink(false)} />
              ) : (
                <button type="button" onClick={() => setPreviewLink(true)} className="group relative h-24 w-40 overflow-hidden rounded bg-gray-900">
                  {parsed.type === 'youtube' ? (
                    <img src={`https://i.ytimg.com/vi/${parsed.id}/mqdefault.jpg`} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs text-white">Vimeo {parsed.id}</span>
                  )}
                  <PlayIcon className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow" />
                </button>
              )}
              <p className="text-xs text-gray-500">
                {L('已识别', 'Detected')}: <b>{parsed.type === 'youtube' ? 'YouTube' : 'Vimeo'}</b> · {parsed.id}
                <br />
                {L('点击缩略图可以先预览，确认无误再添加。', 'Click the thumbnail to preview before adding.')}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" hidden onChange={(e) => void upload(e.target.files?.[0])} />
          <button
            type="button"
            disabled={progress !== null}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
          >
            <ArrowUpTrayIcon className="h-4 w-4" />
            {progress !== null ? L(`上传中 ${progress}%`, `Uploading ${progress}%`) : L('上传视频文件（<100MB）', 'Upload video (<100 MB)')}
          </button>
          {progress !== null && (
            <div className="h-2 flex-1 overflow-hidden rounded bg-gray-100">
              <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>

        {videos.length === 0 ? (
          <p className="text-sm text-gray-500">{L('暂无视频', 'No videos yet')}</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {videos.map((v, i) => (
              <li key={`${v.url}-${i}`} className="space-y-3 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPlayingIdx(playingIdx === i ? null : i)}
                    className="group relative h-16 w-28 shrink-0 overflow-hidden rounded bg-gray-900"
                    title={L('小窗播放', 'Play in mini window')}
                  >
                    {v.type === 'file' ? (
                      <video src={v.url} preload="metadata" muted className="h-full w-full object-cover" />
                    ) : v.thumbnail ? (
                      <img src={v.thumbnail} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-xs text-white">Vimeo</span>
                    )}
                    <PlayIcon className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow" />
                    {i === 0 && <span className="absolute left-1 top-1 rounded bg-red-600 px-1 text-[10px] font-bold text-white">{L('主视频', 'MAIN')}</span>}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <input
                      value={v.title || ''}
                      onChange={(e) => patch(i, { title: e.target.value })}
                      placeholder={L('视频标题（英文，前台显示）', 'Video title')}
                      className="w-full rounded border-gray-300 text-sm"
                    />
                    {v.type === 'file' && (
                      <input
                        value={v.thumbnail || ''}
                        onChange={(e) => patch(i, { thumbnail: e.target.value })}
                        placeholder={L('封面图路径（可选，如 /uploads/media/xxx.jpg）', 'Poster image path (optional)')}
                        className="w-full rounded border-gray-300 text-xs"
                      />
                    )}
                    <a href={v.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-blue-600">
                      {v.type.toUpperCase()} · {v.url}
                    </a>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => move(i, -1)} aria-label="up" disabled={i === 0} className="disabled:opacity-30">
                      <ArrowUpIcon className="h-4 w-4 text-gray-500" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} aria-label="down" disabled={i === videos.length - 1} className="disabled:opacity-30">
                      <ArrowDownIcon className="h-4 w-4 text-gray-500" />
                    </button>
                    <button type="button" onClick={() => remove(i)} aria-label="delete">
                      <TrashIcon className="h-4 w-4 text-red-500" />
                    </button>
                  </div>
                </div>
                {playingIdx === i && <MiniPlayer video={v} onClose={() => setPlayingIdx(null)} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
