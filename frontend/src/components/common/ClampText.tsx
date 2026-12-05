'use client';

import { useEffect, useRef, useState } from 'react';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

// Long intro copy is clamped on phones so products show up right away; the full
// text stays in the HTML for search engines and opens with one tap.
export default function ClampText({
  text,
  className = '',
  mobileLines = 3,
}: {
  text: string;
  className?: string;
  mobileLines?: 1 | 2 | 3;
}) {
  const { t } = usePublicI18n();
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [text]);

  const clampClass =
    mobileLines === 1
      ? 'line-clamp-1 sm:line-clamp-none'
      : mobileLines === 2
        ? 'line-clamp-2 sm:line-clamp-none'
        : 'line-clamp-3 sm:line-clamp-none';

  return (
    <div className={mobileLines === 1 && !expanded ? 'flex items-baseline gap-1.5 sm:block' : undefined}>
      <p ref={ref} className={`min-w-0 ${className} ${expanded ? '' : clampClass}`}>{text}</p>
      {clamped || expanded ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className={`shrink-0 text-xs font-bold text-[var(--site-primary)] underline underline-offset-2 sm:hidden ${
            mobileLines === 1 && !expanded ? '' : 'mt-1 block'
          }`}
        >
          {expanded ? t('store.readLess') : t('store.readMore')}
        </button>
      ) : null}
    </div>
  );
}
