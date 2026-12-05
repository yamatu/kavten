'use client';

import { useEffect, useState } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
} from '@heroicons/react/24/outline';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  showFirstLast?: boolean;
  showPageNumbers?: boolean;
  maxVisiblePages?: number;
  showJump?: boolean;
  className?: string;
}

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  showFirstLast = true,
  showPageNumbers = true,
  maxVisiblePages = 5,
  showJump = false,
  className = '',
}: PaginationProps) {
  const [jumpValue, setJumpValue] = useState(String(currentPage));

  useEffect(() => {
    setJumpValue(String(currentPage));
  }, [currentPage]);

  const getVisiblePages = () => {
    const pages: (number | string)[] = [];

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      let start = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
      const end = Math.min(totalPages, start + maxVisiblePages - 1);

      if (end - start + 1 < maxVisiblePages) {
        start = Math.max(1, end - maxVisiblePages + 1);
      }

      if (start > 1) {
        pages.push(1);
        if (start > 2) {
          pages.push('...');
        }
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < totalPages) {
        if (end < totalPages - 1) {
          pages.push('...');
        }
        pages.push(totalPages);
      }
    }

    return pages;
  };

  const visiblePages = getVisiblePages();

  const handlePageClick = (page: number | string) => {
    if (typeof page === 'number' && page !== currentPage && page >= 1 && page <= totalPages) {
      onPageChange(page);
    }
  };

  const submitJump = () => {
    const n = parseInt(jumpValue, 10);
    if (Number.isFinite(n)) {
      const clamped = Math.min(totalPages, Math.max(1, n));
      if (clamped !== currentPage) onPageChange(clamped);
    }
  };

  const canGoPrevious = currentPage > 1;
  const canGoNext = currentPage < totalPages;

  if (totalPages <= 1) return null;

  return (
    <nav className={`w-full ${className}`} aria-label="Pagination">
      {/* Mobile pagination */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => handlePageClick(currentPage - 1)}
          disabled={!canGoPrevious}
          className="kv-page-btn gap-1 px-3 text-xs"
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
          <span>Prev</span>
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--site-ink)]/20 bg-[var(--site-cream)] px-3 py-1 text-xs font-bold text-[var(--site-ink)]">
          <span>Page</span>
          <span className="text-[var(--site-primary)]">{currentPage}</span>
          <span className="opacity-50">/</span>
          <span>{totalPages}</span>
        </span>

        <button
          type="button"
          onClick={() => handlePageClick(currentPage + 1)}
          disabled={!canGoNext}
          className="kv-page-btn gap-1 px-3 text-xs"
        >
          <span>Next</span>
          <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Desktop pagination */}
      <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--site-muted)]">
          <span>Page</span>
          <span className="inline-flex min-w-[1.6rem] items-center justify-center rounded-md bg-[var(--site-cream)] px-1.5 py-0.5 font-extrabold text-[var(--site-ink)]">
            {currentPage}
          </span>
          <span>of</span>
          <span className="font-bold text-[var(--site-ink)]">{totalPages}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {showFirstLast && (
            <button
              type="button"
              onClick={() => handlePageClick(1)}
              disabled={currentPage === 1}
              className="kv-page-btn px-2"
              aria-label="First page"
              title="First page"
            >
              <ChevronDoubleLeftIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePageClick(currentPage - 1)}
            disabled={!canGoPrevious}
            className="kv-page-btn gap-1 px-2.5"
            aria-label="Previous page"
            title="Previous page"
          >
            <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          {showPageNumbers &&
            visiblePages.map((page, index) =>
              page === '...' ? (
                <span key={`ellipsis-${index}`} className="kv-page-ellipsis" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  type="button"
                  key={`page-${page}`}
                  onClick={() => handlePageClick(page)}
                  className={`kv-page-btn ${page === currentPage ? 'kv-page-btn-active' : ''}`}
                  aria-label={`Go to page ${page}`}
                  aria-current={page === currentPage ? 'page' : undefined}
                >
                  {page}
                </button>
              ),
            )}

          <button
            type="button"
            onClick={() => handlePageClick(currentPage + 1)}
            disabled={!canGoNext}
            className="kv-page-btn gap-1 px-2.5"
            aria-label="Next page"
            title="Next page"
          >
            <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
          </button>

          {showFirstLast && (
            <button
              type="button"
              onClick={() => handlePageClick(totalPages)}
              disabled={currentPage === totalPages}
              className="kv-page-btn px-2"
              aria-label="Last page"
              title="Last page"
            >
              <ChevronDoubleRightIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {showJump ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitJump();
            }}
            className="flex items-center gap-2 text-sm text-[var(--site-muted)]"
          >
            <label htmlFor="kv-page-jump" className="whitespace-nowrap text-xs font-semibold sm:text-sm">
              Go to
            </label>
            <input
              id="kv-page-jump"
              inputMode="numeric"
              type="number"
              min={1}
              max={totalPages}
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              className="site-input h-[2.15rem] w-16 px-2 text-center text-sm font-bold"
            />
            <button type="submit" className="kv-page-go-btn">
              Go
            </button>
          </form>
        ) : null}
      </div>
    </nav>
  );
}
