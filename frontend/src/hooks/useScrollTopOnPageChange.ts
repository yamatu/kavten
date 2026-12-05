'use client';

import { useEffect, useRef } from 'react';

/**
 * Jump to the top of the window when the listing page number changes.
 *
 * - Back/forward navigation keeps the browser's own scroll restoration.
 * - When something other than the page changed (filters, sort, page size),
 *   we stay put so tweaking a filter in the sidebar doesn't yank the view.
 *
 * @param page       current page number
 * @param contextKey stable string describing everything except the page
 */
export function useScrollTopOnPageChange(page: number | string | undefined, contextKey: string) {
  const prev = useRef({ page, contextKey });
  const poppedAt = useRef(0);

  useEffect(() => {
    const onPop = () => {
      poppedAt.current = Date.now();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const before = prev.current;
    prev.current = { page, contextKey };
    if (String(before.page) === String(page)) return;
    if (before.contextKey !== contextKey) return;
    if (Date.now() - poppedAt.current < 1500) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page, contextKey]);
}
