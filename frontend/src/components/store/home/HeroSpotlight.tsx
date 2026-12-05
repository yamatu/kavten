'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';

export type SpotlightPick = {
  id: number;
  name: string;
  image: string;
  href: string;
  price: string;
  compare?: string;
  pct?: number;
};

type Labels = { kicker: string; view: string; prev: string; next: string; show: string };

/**
 * Homepage hero showcase: one large product on stage at a time instead of a
 * collage of uneven cards. Rotates every 6s (driven by the progress bar's CSS
 * animation, so hover / focus / reduced-motion pause it for free).
 *   desktop & tablet: stage + 4 thumbnails underneath
 *   phone:            stage + dots, swipe left/right on the image
 */
export default function HeroSpotlight({ picks, labels }: { picks: SpotlightPick[]; labels: Labels }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = picks.length;

  const go = useCallback((index: number) => setActive(((index % count) + count) % count), [count]);
  const current = picks[active];
  if (!current) return null;

  return (
    <div
      className="mx-auto w-full max-w-[36rem]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="kv-card relative overflow-hidden">
        {/* Stage */}
        <div
          className="group/stage relative aspect-[4/3] bg-[radial-gradient(ellipse_at_50%_45%,#ffffff_0%,#ffffff_45%,#f7efe3_100%)]"
          onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 40) go(active + (dx < 0 ? 1 : -1));
          }}
        >
          {picks.map((pick, index) => (
            <Link
              key={pick.id}
              href={pick.href}
              tabIndex={index === active ? 0 : -1}
              aria-hidden={index === active ? undefined : true}
              className={`group absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none ${index === active ? 'z-10 opacity-100' : 'pointer-events-none opacity-0'}`}
            >
              <Image
                src={pick.image}
                alt={pick.name}
                fill
                priority={index === 0}
                sizes="(min-width: 1024px) 36rem, (min-width: 768px) 46vw, 92vw"
                className={`object-contain p-5 transition-transform duration-[900ms] ease-out sm:p-8 motion-reduce:transition-none ${index === active ? 'scale-100' : 'scale-95'} group-hover:scale-[1.04]`}
              />
            </Link>
          ))}

          <span className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center rounded-full border-[1.5px] border-[var(--site-ink)]/85 bg-[var(--site-yellow)] px-2.5 py-1 text-[0.65rem] font-extrabold uppercase tracking-[0.06em] text-[var(--site-ink)] sm:left-4 sm:top-4">
            {labels.kicker} · {active + 1}/{count}
          </span>
          {current.pct ? (
            <span className="pointer-events-none absolute right-3 top-3 z-20 rounded-full border-2 border-[var(--site-ink)] bg-[var(--site-primary)] px-2.5 py-1 text-xs font-extrabold text-white shadow-[2px_2px_0_var(--site-ink)] sm:right-4 sm:top-4">
              −{current.pct}%
            </span>
          ) : null}

          {count > 1 ? (
            <>
              <button
                type="button"
                onClick={() => go(active - 1)}
                aria-label={labels.prev}
                className="absolute left-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/80 bg-white/90 text-[var(--site-ink)] opacity-0 shadow-[2px_2px_0_rgba(31,27,24,0.15)] transition-opacity duration-200 hover:bg-[var(--site-yellow)] focus-visible:opacity-100 sm:flex group-hover/stage:opacity-100"
              >
                <ChevronLeftIcon className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(active + 1)}
                aria-label={labels.next}
                className="absolute right-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/80 bg-white/90 text-[var(--site-ink)] opacity-0 shadow-[2px_2px_0_rgba(31,27,24,0.15)] transition-opacity duration-200 hover:bg-[var(--site-yellow)] focus-visible:opacity-100 sm:flex group-hover/stage:opacity-100"
              >
                <ChevronRightIcon className="h-4 w-4" aria-hidden />
              </button>
            </>
          ) : null}
        </div>

        {/* Caption */}
        <div className="flex items-center justify-between gap-3 border-t-2 border-[var(--site-ink)]/10 px-4 py-3 sm:px-5 sm:py-4">
          <div key={current.id} className="kv-hero-caption min-w-0">
            <p className="line-clamp-1 text-sm font-extrabold text-[var(--site-ink)] sm:text-base">{current.name}</p>
            <p className="mt-0.5 flex items-baseline gap-2">
              <span className={`text-lg font-extrabold ${current.compare ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]'}`}>{current.price}</span>
              {current.compare ? <s className="text-xs font-semibold text-[var(--site-muted)]">{current.compare}</s> : null}
            </p>
          </div>
          <Link href={current.href} className="kv-btn kv-btn-red kv-btn-sm shrink-0">
            {labels.view} <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {/* Progress: its animationend advances the slide */}
        {count > 1 ? (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-[var(--site-ink)]/5" aria-hidden>
            <span
              key={active}
              className="kv-hero-progress block h-full bg-[var(--site-primary)]"
              style={{ animationPlayState: paused ? 'paused' : 'running' }}
              onAnimationEnd={() => go(active + 1)}
            />
          </span>
        ) : null}
      </div>

      {count > 1 ? (
        <>
          {/* Phone: dots */}
          <div className="mt-3 flex justify-center gap-2 sm:hidden" role="tablist" aria-label={labels.kicker}>
            {picks.map((pick, index) => (
              <button
                key={pick.id}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={`${labels.show} ${index + 1}`}
                onClick={() => go(index)}
                className={`h-2 rounded-full transition-all duration-300 ${index === active ? 'w-6 bg-[var(--site-primary)]' : 'w-2 bg-[var(--site-ink)]/25'}`}
              />
            ))}
          </div>

          {/* Tablet / desktop: thumbnails */}
          <div className="mt-4 hidden gap-3 sm:grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} role="tablist" aria-label={labels.kicker}>
            {picks.map((pick, index) => (
              <button
                key={pick.id}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={`${labels.show}: ${pick.name}`}
                onClick={() => go(index)}
                className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-white transition-all duration-200 ${index === active ? 'border-[var(--site-ink)] shadow-[3px_3px_0_var(--site-primary)]' : 'border-[var(--site-ink)]/15 opacity-70 hover:-translate-y-0.5 hover:border-[var(--site-ink)]/60 hover:opacity-100'}`}
              >
                <Image src={pick.image} alt="" fill sizes="120px" className="object-contain p-1.5" />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
