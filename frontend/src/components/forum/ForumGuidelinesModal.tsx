'use client';

import { useEffect } from 'react';
import {
  CheckCircleIcon,
  ShieldCheckIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { ForumPublicConfig } from '@/services/forum.service';

const ACK_STORAGE_KEY = 'kavten_forum_guidelines_ack_version';

export function hasAcknowledgedGuidelines(version: number): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(ACK_STORAGE_KEY);
    return Number(raw || 0) >= version;
  } catch {
    return true;
  }
}

export function markGuidelinesAcknowledged(version: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACK_STORAGE_KEY, String(version));
  } catch {
    // ignore storage errors
  }
}

interface ForumGuidelinesModalProps {
  open: boolean;
  config: ForumPublicConfig;
  isFirstVisit: boolean;
  onAccept: () => void;
  onClose: () => void;
}

export default function ForumGuidelinesModal({
  open,
  config,
  isFirstVisit,
  onAccept,
  onClose,
}: ForumGuidelinesModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFirstVisit) onAccept();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, isFirstVisit, onAccept, onClose]);

  if (!open) return null;

  const dismiss = () => (isFirstVisit ? onAccept() : onClose());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forum-guidelines-title"
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={dismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-x-2 border-t-2 border-[var(--site-ink)] bg-white shadow-[0_-8px_28px_rgba(31,27,24,0.22)] sm:max-h-[86vh] sm:rounded-2xl sm:border-2 sm:shadow-[8px_8px_0_var(--site-ink)]"
      >
        {/* Sticky compact header (never clips off-screen on mobile) */}
        <div
          className="relative shrink-0 border-b border-[#ece2d3] px-4 pb-3.5 pt-2.5 sm:px-6 sm:py-5"
          style={{ background: 'linear-gradient(180deg, #fffdf9 0%, #fbf3e4 100%)' }}
        >
          {/* Mobile bottom-sheet handle */}
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#d6c8b2] sm:hidden" aria-hidden="true" />

          <button
            type="button"
            onClick={dismiss}
            aria-label="Close guidelines"
            className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#dfd2be] bg-white text-[var(--site-muted)] transition hover:border-[var(--site-ink)] hover:text-[var(--site-ink)] sm:right-4 sm:top-4 sm:h-8 sm:w-8"
          >
            <XMarkIcon className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--site-ink)] sm:px-3 sm:text-[11px]">
            <ShieldCheckIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
            {isFirstVisit ? 'Welcome to Kavten Forum' : 'Community Rules'}
          </span>

          <h2 id="forum-guidelines-title" className="kv-display mt-2 pr-10 text-xl font-extrabold leading-tight text-[var(--site-ink)] sm:mt-3 sm:text-2xl">
            {config.guidelines_title || 'Kavten Community Guidelines'}
          </h2>
          {config.guidelines_intro ? (
            <p className="mt-1 text-xs leading-relaxed text-[var(--site-muted)] sm:mt-1.5 sm:text-sm">
              {config.guidelines_intro}
            </p>
          ) : null}
        </div>

        {/* Independently scrollable rules list (flex-1 min-h-0 guarantees footer stays visible) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-6 sm:py-5">
          <ol className="space-y-2 sm:space-y-2.5">
            {(config.guidelines_rules || []).map((rule, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-[#ece2d3] bg-[#fdfaf5] p-2.5 text-[13px] leading-relaxed text-[var(--site-ink)] sm:gap-3 sm:p-3 sm:text-sm"
              >
                <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] text-[11px] font-extrabold text-[var(--site-ink)] sm:h-6 sm:w-6 sm:text-xs">
                  {idx + 1}
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>

          <div className="mt-3 rounded-xl border border-[#e7d6b5] bg-[#fffaf0] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--site-muted)] sm:mt-4 sm:px-4 sm:py-3">
            <span className="font-extrabold text-[var(--site-ink)]">How review &amp; moderation works: </span>
            {config.posts_need_approval
              ? 'New topics go through a quick Kavten moderator check before going public so every thread stays high-signal and spam-free. You can still view or edit your pending topic right away.'
              : 'Topics publish immediately, while spam links, blocked terms, and member reports are automatically routed to our moderation queue.'}
          </div>
        </div>

        {/* Always-visible sticky Footer CTA with mobile safe-area inset */}
        <div className="shrink-0 flex flex-col-reverse items-center justify-between gap-2 border-t border-[#ece2d3] bg-[var(--site-cream)]/90 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:gap-3 sm:px-6 sm:py-4">
          <span className="text-[11px] font-semibold text-[var(--site-muted)] sm:text-xs">
            Guidelines v{config.guidelines_version || 1} · You can reopen this anytime
          </span>
          <button
            type="button"
            onClick={onAccept}
            className="pdp-action-btn pdp-action-btn--cart w-full justify-center sm:w-auto"
          >
            <CheckCircleIcon className="h-4.5 w-4.5" aria-hidden="true" />
            <span>{isFirstVisit ? 'Got it — Enter the Forum' : 'Close'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
