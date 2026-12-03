'use client';

import { useEffect, useRef, useState } from 'react';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

// Long intro copy is clamped on phones so products show up sooner; the full
// text stays in the HTML for search engines and opens with one tap.
export default function ClampText({ text, className = '' }: { text: string; className?: string }) {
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

  return (
    <div>
      <p ref={ref} className={`${className} ${expanded ? '' : 'line-clamp-3 sm:line-clamp-none'}`}>{text}</p>
      {clamped || expanded ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-1 text-sm font-bold text-[var(--site-primary)] underline underline-offset-2 sm:hidden"
        >
          {expanded ? t('store.readLess') : t('store.readMore')}
        </button>
      ) : null}
    </div>
  );
}
