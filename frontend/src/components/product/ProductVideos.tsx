'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUturnUpIcon, PlayCircleIcon, XMarkIcon } from '@heroicons/react/24/solid';
import type { ProductVideo } from '@/types';

/** Dispatch on window (detail = video index) to start a product video from anywhere on the page. */
export const PLAY_PRODUCT_VIDEO_EVENT = 'kv:play-product-video';

export function parseProductVideos(raw?: string | null): ProductVideo[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((v): v is ProductVideo => !!v && typeof v === 'object' && typeof (v as ProductVideo).url === 'string' && !!(v as ProductVideo).type);
  } catch {
    return [];
  }
}

export function productVideoThumbnail(v: ProductVideo): string {
  if (v.thumbnail) return v.thumbnail;
  if (v.type === 'youtube' && v.video_id) return `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`;
  return '';
}

function embedUrl(v: ProductVideo): string | null {
  if (v.type === 'youtube' && v.video_id) {
    return `https://www.youtube-nocookie.com/embed/${v.video_id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
  }
  if (v.type === 'vimeo' && v.video_id) return `https://player.vimeo.com/video/${v.video_id}?autoplay=1&dnt=1`;
  return null;
}

function videoTitle(v: ProductVideo, productName: string, i: number) {
  return v.title || `${productName} video ${i + 1}`;
}

export default function ProductVideos({ videos, productName }: { videos: ProductVideo[]; productName: string }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [docked, setDocked] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const current = videos[Math.min(active, Math.max(videos.length - 1, 0))];
  const title = current ? videoTitle(current, productName, active) : '';

  // While a video plays, scrolling it out of view moves it into a mini window
  // (bottom-left, clear of the WhatsApp / cart buttons) so it keeps playing.
  useEffect(() => {
    if (!playing || !anchorRef.current || typeof IntersectionObserver === 'undefined') {
      setDocked(false);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setDocked(!entry.isIntersecting), { threshold: 0.2 });
    io.observe(anchorRef.current);
    return () => io.disconnect();
  }, [playing]);

  const play = useCallback((index: number) => {
    setActive(index);
    setPlaying(true);
  }, []);

  // "Watch video" buttons elsewhere on the page (e.g. under the gallery).
  useEffect(() => {
    const handler = (e: Event) => {
      const idx = Number((e as CustomEvent<number>).detail) || 0;
      play(idx);
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener(PLAY_PRODUCT_VIDEO_EVENT, handler);
    return () => window.removeEventListener(PLAY_PRODUCT_VIDEO_EVENT, handler);
  }, [play]);

  if (!current) return null;

  const closeMini = () => {
    setPlaying(false);
    setDocked(false);
  };
  const backToVideo = () => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const src = embedUrl(current);
  const poster = productVideoThumbnail(current);

  let player: ReactNode;
  if (current.type === 'file') {
    player = (
      <video
        key={current.url}
        controls
        playsInline
        preload="metadata"
        poster={poster || undefined}
        className="h-full w-full bg-black"
        aria-label={title}
        onPlay={() => setPlaying(true)}
        onEnded={() => setPlaying(false)}
      >
        <source src={current.url} type={current.url.endsWith('.webm') ? 'video/webm' : 'video/mp4'} />
        Your browser does not support HTML5 video.
      </video>
    );
  } else if (playing && src) {
    player = (
      <iframe
        key={src}
        src={src}
        title={title}
        className="h-full w-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    );
  } else {
    // Lightweight facade: the YouTube / Vimeo player loads only after a click.
    player = (
      <button type="button" onClick={() => play(active)} className="group relative block h-full w-full" aria-label={`Play video: ${title}`}>
        {poster ? (
          <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100" />
        ) : (
          <span className="block h-full w-full bg-gradient-to-br from-slate-800 to-slate-950" />
        )}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-left text-sm font-semibold text-white">
          {title}
        </span>
        <PlayCircleIcon className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow-lg transition-transform group-hover:scale-110 sm:h-20 sm:w-20" />
      </button>
    );
  }

  const isMini = playing && docked;

  return (
    <section ref={sectionRef} id="product-videos" className="scroll-mt-24" aria-labelledby="product-videos-heading">
      <h2 id="product-videos-heading" className="kv-display mb-4 text-xl font-extrabold text-[var(--site-ink)] sm:text-2xl">
        Watch it run
      </h2>
      <div className={videos.length > 1 ? 'grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
        <figure className="min-w-0">
          <div ref={anchorRef} className="pdp-video-frame relative aspect-video w-full overflow-hidden rounded-xl border-2 border-[var(--site-ink)] bg-black">
            {isMini && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/80">
                <span>Playing in the mini player</span>
              </div>
            )}
            {/* Same element in both states so the player is never reloaded when it docks. */}
            <div
              className={
                isMini
                  ? 'fixed bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] left-3 z-[70] w-[min(360px,calc(100vw-5.5rem))] overflow-hidden rounded-lg bg-black shadow-2xl ring-1 ring-black/40'
                  : 'absolute inset-0'
              }
            >
              {isMini && (
                <div className="flex items-center gap-1 bg-slate-950 px-2 py-1 text-xs text-white">
                  <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
                  <button type="button" onClick={backToVideo} className="rounded p-1 hover:bg-white/15" aria-label="Back to video">
                    <ArrowUturnUpIcon className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={closeMini} className="rounded p-1 hover:bg-white/15" aria-label="Close mini player">
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className={isMini ? 'relative aspect-video w-full' : 'h-full w-full'}>{player}</div>
            </div>
          </div>
          <figcaption className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-800">
            <span className="truncate">{title}</span>
            {current.type !== 'file' && (
              <a href={current.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-[var(--site-primary)]">
                {current.type === 'youtube' ? 'Watch on YouTube' : 'Watch on Vimeo'} ↗
              </a>
            )}
          </figcaption>
        </figure>

        {videos.length > 1 && (
          <ol className="flex gap-3 overflow-x-auto pb-1 lg:max-h-[420px] lg:flex-col lg:overflow-y-auto lg:overflow-x-visible" aria-label="More videos">
            {videos.map((v, i) => {
              const thumb = productVideoThumbnail(v);
              const selected = i === active;
              return (
                <li key={`${v.type}-${v.url}`} className="w-48 shrink-0 lg:w-auto">
                  <button
                    type="button"
                    onClick={() => play(i)}
                    aria-current={selected ? 'true' : undefined}
                    className={`flex w-full flex-col gap-2 rounded-lg border-2 p-1.5 text-left transition-colors lg:flex-row lg:items-center ${selected ? 'border-[var(--site-primary)] bg-blue-50' : 'border-transparent hover:border-slate-300'}`}
                  >
                    <span className="relative block aspect-video w-full shrink-0 overflow-hidden rounded bg-slate-900 lg:w-32">
                      {thumb ? <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                      <PlayCircleIcon className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 text-white/90" />
                    </span>
                    <span className="line-clamp-2 text-xs font-semibold text-slate-800">{videoTitle(v, productName, i)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
