'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';

type RailState = {
  measured: boolean;
  overflow: boolean;
  ratio: number;
  progress: number;
  atStart: boolean;
  atEnd: boolean;
};

const INITIAL: RailState = { measured: false, overflow: false, ratio: 1, progress: 0, atStart: true, atEnd: false };

/**
 * Horizontal product rail with the native scrollbar hidden and replaced by a
 * slim rounded progress track plus prev/next buttons, so it matches the
 * site's bordered "sticker" style on any background.
 */
export default function ShelfRail({
  children,
  prevLabel,
  nextLabel,
  className = '',
}: {
  children: ReactNode;
  prevLabel: string;
  nextLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RailState>(INITIAL);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const overflow = max > 4;
    setState({
      measured: true,
      overflow,
      ratio: overflow ? Math.max(0.08, el.clientWidth / el.scrollWidth) : 1,
      progress: overflow ? Math.min(1, Math.max(0, el.scrollLeft / max)) : 0,
      atStart: el.scrollLeft <= 4,
      atEnd: el.scrollLeft >= max - 4,
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    window.addEventListener('resize', schedule);
    return () => {
      el.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [measure]);

  const step = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 16;
    const unit = card ? card.getBoundingClientRect().width + gap : el.clientWidth * 0.8;
    const perView = Math.max(1, Math.floor((el.clientWidth + gap) / unit));
    el.scrollBy({ left: dir * unit * perView, behavior: 'smooth' });
  };

  const onTrackClick = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.scrollTo({ left: fraction * (el.scrollWidth - el.clientWidth), behavior: 'smooth' });
  };

  const hideControls = state.measured && !state.overflow;
  const btn =
    'flex h-10 w-10 items-center justify-center rounded-full border-2 border-[var(--site-ink)]/85 bg-white text-[var(--site-ink)] shadow-[2px_2px_0_rgba(31,27,24,0.16)] transition-colors duration-150 hover:bg-[var(--site-ink)] hover:text-white disabled:cursor-default disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-[var(--site-ink)]';

  return (
    <div>
      <div ref={ref} className={`kv-rail kv-scrollbar-none ${className}`}>
        {children}
      </div>
      {hideControls ? null : (
        <div className={`mt-1 flex items-center gap-4 ${state.measured ? '' : 'invisible'}`}>
          <div className="flex-1 cursor-pointer py-2" onClick={onTrackClick} aria-hidden>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-[var(--site-ink)]/10">
              <div
                className="absolute inset-y-0 rounded-full bg-[var(--site-primary)]"
                style={{ width: `${state.ratio * 100}%`, left: `${state.progress * (1 - state.ratio) * 100}%` }}
              />
            </div>
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <button type="button" className={btn} onClick={() => step(-1)} disabled={state.atStart} aria-label={prevLabel}>
              <ChevronLeftIcon className="h-5 w-5" strokeWidth={2.2} />
            </button>
            <button type="button" className={btn} onClick={() => step(1)} disabled={state.atEnd} aria-label={nextLabel}>
              <ChevronRightIcon className="h-5 w-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
