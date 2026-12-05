'use client';

import { useEffect, useRef, useState } from 'react';

const SORT_OPTIONS: Array<{ key: 'active' | 'new' | 'top'; label: string }> = [
  { key: 'active', label: 'Latest activity' },
  { key: 'new', label: 'Newest' },
  { key: 'top', label: 'Most liked' },
];

interface ForumSortTabsProps {
  value: string;
  loading?: boolean;
  onChange: (nextSort: 'active' | 'new' | 'top') => void;
}

export default function ForumSortTabs({ value, loading = false, onChange }: ForumSortTabsProps) {
  const activeKey = value === 'new' || value === 'top' ? value : 'active';
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const update = () => {
      const el = btnRefs.current.get(activeKey);
      if (!el) return;
      setPill((prev) => ({ left: el.offsetLeft, width: el.offsetWidth, ready: prev.ready || el.offsetWidth > 0 }));
    };
    const raf = window.requestAnimationFrame(update);
    window.addEventListener('resize', update);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
    };
  }, [activeKey]);

  return (
    <div
      role="tablist"
      aria-label="Sort topics"
      className="relative inline-flex shrink-0 items-center rounded-full border-2 border-[var(--site-ink)] bg-white p-1 shadow-[3px_3px_0_rgba(31,27,24,0.12)]"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1 top-1 left-0 rounded-full bg-[var(--site-ink)] ${
          loading ? 'opacity-85' : ''
        }`}
        style={{
          width: pill.width,
          transform: `translateX(${pill.left}px)`,
          opacity: pill.width > 0 ? 1 : 0,
          transition: pill.ready
            ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      />
      {SORT_OPTIONS.map((opt) => {
        const selected = activeKey === opt.key;
        return (
          <button
            key={opt.key}
            ref={(node) => {
              if (node) btnRefs.current.set(opt.key, node);
              else btnRefs.current.delete(opt.key);
            }}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => onChange(opt.key)}
            className={`relative z-10 flex items-center justify-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--site-primary)] sm:text-[13px] ${
              selected ? 'text-white' : 'text-[var(--site-muted)] hover:text-[var(--site-ink)]'
            }`}
          >
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
