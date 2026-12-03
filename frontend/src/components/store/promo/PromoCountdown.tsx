'use client';

import { useEffect, useState } from 'react';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Live countdown to `to`. Renders a fixed-width placeholder on the server so
 *  hydration never mismatches and the layout does not shift. */
export default function PromoCountdown({ to, className = '', prefix }: { to: string; className?: string; prefix?: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const end = new Date(to).getTime();
  if (!Number.isFinite(end)) return null;
  if (now === null) {
    return <span className={`inline-block min-w-[8ch] tabular-nums ${className}`} aria-hidden>&nbsp;</span>;
  }
  const ms = end - now;
  if (ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (
    <span className={`inline-block tabular-nums ${className}`} role="timer" aria-live="off">
      {prefix ? `${prefix} ` : ''}
      {d > 0 ? `${d}d ` : ''}
      {pad(h)}:{pad(m)}:{pad(s)}
    </span>
  );
}
