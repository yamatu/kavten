'use client';

import Link from 'next/link';
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  BoltIcon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import type { ProductManualSummary } from '@/types';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';

interface ProductManualsSectionProps {
  manuals?: ProductManualSummary[];
  productName?: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

function docTypeBadge(docType: string): { label: string; tone: string } {
  switch (docType) {
    case 'wiring':
      return { label: 'Wiring Diagram', tone: 'bg-amber-50 text-amber-900 border-amber-200' };
    case 'base':
      return { label: 'Base Guide', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' };
    case 'vehicle':
      return { label: 'Chassis Manual', tone: 'bg-sky-50 text-sky-900 border-sky-200' };
    default:
      return { label: 'Manual', tone: 'bg-rose-50 text-rose-900 border-rose-200' };
  }
}

export default function ProductManualsSection({ manuals }: ProductManualsSectionProps) {
  const { href } = usePublicI18n();

  if (!manuals || manuals.length === 0) return null;

  return (
    <section id="manuals" className="scroll-mt-24">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2 sm:mb-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">
            Manuals &amp; Wiring Diagrams (PDF)
          </h2>
          <span className="text-xs text-slate-500">
            Free download · also emailed after purchase
          </span>
        </div>
        <Link
          href={href('/manuals')}
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--site-primary)] hover:underline sm:text-sm"
        >
          <span>All manuals</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      </div>

      <div className="site-detail-panel overflow-hidden">
        <ul className="divide-y divide-[#eee5d6]">
          {manuals.map((manual) => {
            const badge = docTypeBadge(manual.doc_type);
            const sizeStr = formatBytes(manual.file_size_bytes);
            const meta = [manual.pages > 0 ? `${manual.pages}p` : '', sizeStr].filter(Boolean).join(' · ');
            const isWiring = manual.doc_type === 'wiring';
            const isBase = manual.doc_type === 'base';

            return (
              <li
                key={manual.id}
                className="flex flex-col gap-2.5 px-3.5 py-3 transition-colors hover:bg-[#fdfaf4] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-3.5"
              >
                <div className="flex min-w-0 items-start gap-3 sm:items-center">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e3d5be] bg-[#fbf7f0] text-[var(--site-primary)] sm:mt-0">
                    {isWiring ? (
                      <BoltIcon className="h-4 w-4" aria-hidden="true" />
                    ) : isBase ? (
                      <WrenchScrewdriverIcon className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        href={href(`/manuals/${manual.slug}`)}
                        className="truncate text-sm font-semibold text-slate-950 transition-colors hover:text-[var(--site-primary)] hover:underline"
                      >
                        {manual.title}
                      </Link>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badge.tone}`}>
                        {badge.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          manual.language === 'CN'
                            ? 'border-stone-200 bg-stone-100 text-stone-700'
                            : 'border-blue-200 bg-blue-50 text-blue-900'
                        }`}
                      >
                        {manual.language === 'CN' ? '中文 CN' : 'English EN'}
                      </span>
                      {meta ? (
                        <span className="font-mono text-[11px] text-slate-500">{meta}</span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="grid shrink-0 grid-cols-2 gap-2 pl-11 sm:flex sm:items-center sm:pl-0">
                  <a
                    href={manual.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--site-ink)] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[var(--site-primary)]"
                  >
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View PDF</span>
                  </a>
                  <a
                    href={manual.download_url}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d6c8b2] bg-white px-3 py-1.5 text-xs font-bold text-slate-900 transition-colors hover:border-[var(--site-ink)] hover:bg-[#f6efe2]"
                  >
                    <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
