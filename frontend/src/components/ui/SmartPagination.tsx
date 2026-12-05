'use client';

import { useState, type ButtonHTMLAttributes } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';

function PageControl({
  href,
  rel,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { href?: string; rel?: string }) {
  if (href && !disabled) {
    return (
      <Link
        href={href}
        rel={rel}
        className={props.className}
        aria-current={props['aria-current']}
        aria-label={props['aria-label']}
        prefetch={false}
        scroll={false}
      >
        {children}
      </Link>
    );
  }
  return (
    <button {...props} type="button" disabled={disabled}>
      {children}
    </button>
  );
}

interface SmartPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  showPageNumbers?: number;
  getPageHref?: (page: number) => string;
}

export default function SmartPagination({
  currentPage,
  totalPages,
  onPageChange,
  showPageNumbers = 5,
  getPageHref,
}: SmartPaginationProps) {
  const [jumpInput, setJumpInput] = useState('');

  if (totalPages <= 1) return null;

  const getVisiblePages = () => {
    const delta = Math.floor(showPageNumbers / 2);
    let start = Math.max(1, currentPage - delta);
    let end = Math.min(totalPages, currentPage + delta);

    if (end - start + 1 < showPageNumbers) {
      if (start === 1) {
        end = Math.min(totalPages, start + showPageNumbers - 1);
      } else if (end === totalPages) {
        start = Math.max(1, end - showPageNumbers + 1);
      }
    }

    const pages: number[] = [];
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  const visiblePages = getVisiblePages();
  const showFirstPage = visiblePages[0] > 1;
  const showLastPage = visiblePages[visiblePages.length - 1] < totalPages;
  const showFirstEllipsis = visiblePages[0] > 2;
  const showLastEllipsis = visiblePages[visiblePages.length - 1] < totalPages - 1;

  const submitJump = () => {
    const page = parseInt(jumpInput, 10);
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      if (page !== currentPage) onPageChange(page);
      setJumpInput('');
    }
  };

  return (
    <div className="site-toolbar px-3.5 py-2.5 sm:px-5 sm:py-3">
      {/* Mobile pagination */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <PageControl
          href={getPageHref?.(Math.max(1, currentPage - 1))}
          rel="prev"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="kv-page-btn gap-1 px-3 text-xs"
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
          <span>Prev</span>
        </PageControl>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--site-ink)]/20 bg-[var(--site-cream)] px-3 py-1 text-xs font-bold text-[var(--site-ink)]">
          <span>Page</span>
          <span className="text-[var(--site-primary)]">{currentPage}</span>
          <span className="opacity-50">/</span>
          <span>{totalPages}</span>
        </span>

        <PageControl
          href={getPageHref?.(Math.min(totalPages, currentPage + 1))}
          rel="next"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="kv-page-btn gap-1 px-3 text-xs"
        >
          <span>Next</span>
          <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
        </PageControl>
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

        <nav className="flex items-center gap-1.5" aria-label="Pagination">
          <PageControl
            href={getPageHref?.(Math.max(1, currentPage - 1))}
            rel="prev"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            aria-label="Previous page"
            className="kv-page-btn px-2.5"
          >
            <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
          </PageControl>

          {showFirstPage && (
            <>
              <PageControl
                href={getPageHref?.(1)}
                onClick={() => onPageChange(1)}
                className="kv-page-btn"
              >
                1
              </PageControl>
              {showFirstEllipsis && (
                <span className="kv-page-ellipsis" aria-hidden="true">
                  …
                </span>
              )}
            </>
          )}

          {visiblePages.map((page) => (
            <PageControl
              href={getPageHref?.(page)}
              aria-current={page === currentPage ? 'page' : undefined}
              key={page}
              onClick={() => onPageChange(page)}
              className={`kv-page-btn ${page === currentPage ? 'kv-page-btn-active' : ''}`}
            >
              {page}
            </PageControl>
          ))}

          {showLastPage && (
            <>
              {showLastEllipsis && (
                <span className="kv-page-ellipsis" aria-hidden="true">
                  …
                </span>
              )}
              <PageControl
                href={getPageHref?.(totalPages)}
                onClick={() => onPageChange(totalPages)}
                className="kv-page-btn"
              >
                {totalPages}
              </PageControl>
            </>
          )}

          <PageControl
            href={getPageHref?.(Math.min(totalPages, currentPage + 1))}
            rel="next"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            aria-label="Next page"
            className="kv-page-btn px-2.5"
          >
            <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
          </PageControl>
        </nav>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitJump();
          }}
          className="hidden lg:flex lg:items-center lg:gap-2"
        >
          <label htmlFor="page-jump" className="whitespace-nowrap text-sm font-semibold text-[var(--site-muted)]">
            Go to
          </label>
          <input
            id="page-jump"
            type="number"
            inputMode="numeric"
            min={1}
            max={totalPages}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            className="site-input h-[2.15rem] w-16 px-2 text-center text-sm font-bold"
            placeholder={String(currentPage)}
          />
          <button type="submit" className="kv-page-go-btn">
            Go
          </button>
        </form>
      </div>
    </div>
  );
}
