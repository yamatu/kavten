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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forum-guidelines-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={() => (isFirstVisit ? onAccept() : onClose())}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-white shadow-[8px_8px_0_var(--site-ink)]"
      >
        {/* Warm workshop header */}
        <div
          className="relative border-b border-[#ece2d3] px-6 py-5"
          style={{ background: 'linear-gradient(180deg, #fffdf9 0%, #fbf3e4 100%)' }}
        >
          <button
            type="button"
            onClick={() => (isFirstVisit ? onAccept() : onClose())}
            aria-label="Close guidelines"
            className="absolute right-4 top-4 rounded-full border border-[#dfd2be] bg-white p-1.5 text-[var(--site-muted)] transition hover:border-[var(--site-ink)] hover:text-[var(--site-ink)]"
          >
            <XMarkIcon className="h-4.5 w-4.5" />
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--site-ink)]">
            <ShieldCheckIcon className="h-3.5 w-3.5 text-[var(--site-primary)]" aria-hidden="true" />
            {isFirstVisit ? 'Welcome to Kavten Forum' : 'Community Rules'}
          </span>

          <h2 id="forum-guidelines-title" className="kv-display mt-3 text-2xl font-extrabold text-[var(--site-ink)]">
            {config.guidelines_title || 'Kavten Community Guidelines'}
          </h2>
          {config.guidelines_intro ? (
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--site-muted)]">
              {config.guidelines_intro}
            </p>
          ) : null}
        </div>

        {/* Numbered rules */}
        <div className="max-h-[55vh] overflow-y-auto px-6 py-5">
          <ol className="space-y-2.5">
            {(config.guidelines_rules || []).map((rule, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-xl border border-[#ece2d3] bg-[#fdfaf5] p-3 text-sm leading-relaxed text-[var(--site-ink)]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--site-ink)] bg-[var(--site-yellow)] text-xs font-extrabold text-[var(--site-ink)]">
                  {idx + 1}
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>

          <div className="mt-4 rounded-xl border border-[#e7d6b5] bg-[#fffaf0] px-4 py-3 text-xs leading-relaxed text-[var(--site-muted)]">
            <span className="font-extrabold text-[var(--site-ink)]">How review &amp; moderation works: </span>
            {config.posts_need_approval
              ? 'New topics go through a quick Kavten moderator check before going public so every thread stays high-signal and spam-free. You can still view or edit your pending topic right away.'
              : 'Topics publish immediately, while spam links, blocked terms, and member reports are automatically routed to our moderation queue.'}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ece2d3] bg-[var(--site-cream)]/60 px-6 py-4">
          <span className="text-xs font-semibold text-[var(--site-muted)]">
            Guidelines v{config.guidelines_version || 1} · You can reopen this anytime
          </span>
          <button
            type="button"
            onClick={onAccept}
            className="pdp-action-btn pdp-action-btn--cart"
          >
            <CheckCircleIcon className="h-4.5 w-4.5" aria-hidden="true" />
            <span>{isFirstVisit ? 'Got it — Enter the Forum' : 'Close'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
