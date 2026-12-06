'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { ChevronDownIcon } from '@heroicons/react/24/outline';

export interface HomeFaqItem {
  id: string;
  question: string;
  answer: string;
  linkHref?: string;
  linkLabel?: string;
}

function HomeFaqRow({
  item,
  index,
  open,
  onToggle,
}: {
  item: HomeFaqItem;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const answerId = useId();
  const num = String(index + 1).padStart(2, '0');

  return (
    <div className={`transition-colors duration-200 ${open ? 'bg-[#fffcf6]' : 'bg-white'}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={answerId}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-[#fdf8ef] sm:px-6 sm:py-4.5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold transition-colors duration-200 ${
              open
                ? 'bg-[var(--site-primary)] text-white'
                : 'border border-[#e4d8c4] bg-[var(--site-cream)] text-[#6d5a47]'
            }`}
          >
            {num}
          </span>
          <span
            className={`text-sm font-bold leading-snug transition-colors duration-200 sm:text-[15px] ${
              open ? 'text-[var(--site-primary)]' : 'text-[var(--site-ink)]'
            }`}
          >
            {item.question}
          </span>
        </div>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
            open
              ? 'border-[var(--site-primary)]/30 bg-[var(--site-primary)]/10 text-[var(--site-primary)]'
              : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          <ChevronDownIcon
            className={`h-4 w-4 transition-transform duration-300 ease-out ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      <div
        id={answerId}
        aria-hidden={!open}
        inert={!open || undefined}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 pb-4 pt-0.5 sm:px-6 sm:pb-5">
            <div className="border-l-2 border-[var(--site-primary)]/35 pl-3.5 text-sm leading-relaxed text-slate-700 sm:ml-10">
              <p>{item.answer}</p>
              {item.linkHref && item.linkLabel && (
                <Link
                  href={item.linkHref}
                  tabIndex={open ? 0 : -1}
                  className="mt-2 inline-flex items-center text-xs font-extrabold text-[var(--site-primary)] hover:underline"
                >
                  {item.linkLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomeFaqAccordion({ items }: { items: HomeFaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-[var(--site-ink)] bg-white shadow-[5px_5px_0_rgba(31,27,24,0.08)] divide-y divide-[#efe5d5]">
      {items.map((item, idx) => (
        <HomeFaqRow
          key={item.id}
          item={item}
          index={idx}
          open={openIndex === idx}
          onToggle={() => setOpenIndex((prev) => (prev === idx ? null : idx))}
        />
      ))}
    </div>
  );
}
