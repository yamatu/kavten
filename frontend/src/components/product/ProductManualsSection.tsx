'use client';

import { useState } from 'react';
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
      return { label: 'Base & Stand Guide', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' };
    case 'vehicle':
      return { label: 'Chassis Manual', tone: 'bg-sky-50 text-sky-900 border-sky-200' };
    default:
      return { label: 'Operating Manual', tone: 'bg-rose-50 text-rose-900 border-rose-200' };
  }
}

export default function ProductManualsSection({ manuals }: ProductManualsSectionProps) {
  const { href } = usePublicI18n();
  const [showChinese, setShowChinese] = useState(false);

  if (!manuals || manuals.length === 0) return null;

  const enDocs = manuals.filter((m) => m.language !== 'CN');
  const cnDocs = manuals.filter((m) => m.language === 'CN');
  // If a product only has CN docs, show them directly; otherwise show EN upfront + toggle for CN
  const primaryDocs = enDocs.length > 0 ? enDocs : cnDocs;
  const secondaryCnDocs = enDocs.length > 0 ? cnDocs : [];
  const visibleDocs = showChinese ? [...primaryDocs, ...secondaryCnDocs] : primaryDocs;

  return (
    <section id="manuals" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">
            Official Manuals &amp; Wiring Diagrams (PDF)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Instant PDF downloads for assembly, wiring, fuel mix, and tuning — also emailed automatically after purchase.
          </p>
        </div>
        <Link
          href={href('/manuals')}
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--site-primary)] hover:underline sm:text-sm"
        >
          <span>Browse all manuals</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      </div>

      <div className="site-detail-panel overflow-hidden p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {visibleDocs.map((manual) => {
            const badge = docTypeBadge(manual.doc_type);
            const sizeStr = formatBytes(manual.file_size_bytes);
            const specEntries = manual.key_specs ? Object.entries(manual.key_specs).slice(0, 3) : [];
            const isWiring = manual.doc_type === 'wiring';
            const isBase = manual.doc_type === 'base';

            return (
              <div
                key={manual.id}
                className="flex flex-col justify-between rounded-xl border border-[#e6dbc8] bg-[#fcf9f3] p-4 transition-colors hover:border-[#d3c1a5]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e3d5be] bg-white text-[var(--site-primary)]">
                        {isWiring ? (
                          <BoltIcon className="h-5 w-5" aria-hidden="true" />
                        ) : isBase ? (
                          <WrenchScrewdriverIcon className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <DocumentTextIcon className="h-5 w-5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${badge.tone}`}>
                          {badge.label}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-[#dfd2be] bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {manual.language === 'CN' ? '中文 CN' : 'English EN'}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500">
                      {[manual.pages > 0 ? `${manual.pages}p` : '', sizeStr].filter(Boolean).join(' · ')}
                    </span>
                  </div>

                  <h3 className="mt-3 text-sm font-bold leading-snug text-slate-950 sm:text-[15px]">
                    {manual.title}
                  </h3>

                  {manual.summary ? (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {manual.summary}
                    </p>
                  ) : null}

                  {specEntries.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {specEntries.map(([k, v]) => (
                        <span
                          key={k}
                          className="rounded-md border border-[#e8decd] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {v}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 pt-3 border-t border-dashed border-[#e4d8c4] sm:flex sm:items-center">
                  <a
                    href={manual.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--site-ink)] bg-[var(--site-ink)] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--site-primary)] hover:border-[var(--site-primary)]"
                  >
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View PDF</span>
                  </a>
                  <a
                    href={manual.download_url}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d6c8b2] bg-white px-3 py-2 text-xs font-bold text-slate-900 transition-colors hover:border-[var(--site-ink)] hover:bg-[#f6efe2]"
                  >
                    <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {secondaryCnDocs.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#efe7da] pt-3">
            <span className="text-xs text-slate-500">
              {secondaryCnDocs.length} Chinese (中文) edition{secondaryCnDocs.length > 1 ? 's' : ''} also available for this model.
            </span>
            <button
              type="button"
              onClick={() => setShowChinese((prev) => !prev)}
              className="rounded-full border border-[#dfd2be] bg-white px-3 py-1 text-xs font-bold text-slate-800 transition-colors hover:border-[var(--site-ink)]"
            >
              {showChinese ? 'Hide Chinese editions' : `Show Chinese editions (${secondaryCnDocs.length})`}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
