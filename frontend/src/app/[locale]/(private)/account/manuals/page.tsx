'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BoltIcon,
  BookOpenIcon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import AccountShell from '@/components/account/AccountShell';
import { CustomerService } from '@/services/customer.service';
import { useCustomer } from '@/store/customer.store';
import { usePublicI18n } from '@/lib/i18n/PublicI18nProvider';
import type { ProductManualSummary } from '@/types';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function docBadge(docType: string): { label: string; cls: string } {
  switch (docType) {
    case 'wiring':
      return { label: 'Wiring Diagram', cls: 'border-amber-200 bg-amber-50 text-amber-900' };
    case 'base':
      return { label: 'Base Guide', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900' };
    case 'vehicle':
      return { label: 'Chassis Manual', cls: 'border-sky-200 bg-sky-50 text-sky-900' };
    default:
      return { label: 'Operating Manual', cls: 'border-rose-200 bg-rose-50 text-rose-900' };
  }
}

export default function AccountManualsPage() {
  const { href } = usePublicI18n();
  const { isAuthenticated } = useCustomer();
  const [manuals, setManuals] = useState<ProductManualSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadManuals = useCallback(async () => {
    try {
      setLoading(true);
      const data = await CustomerService.getOverview();
      setManuals(data.purchased_manuals || []);
    } catch (error) {
      console.error('Failed to load manuals:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadManuals();
  }, [isAuthenticated, loadManuals]);

  return (
    <AccountShell
      active="manuals"
      title="My PDF Manuals"
      subtitle="Official assembly manuals, wiring diagrams, and parts lists matched to engines you have ordered."
      headerAction={
        <Link
          href={href('/manuals')}
          className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-extrabold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
        >
          <span>Full PDF Manuals Library</span>
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      }
      badges={{ manuals: manuals.length }}
    >
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[16px] border border-[#e5d9c6] bg-white" />
          ))}
        </div>
      ) : manuals.length > 0 ? (
        <section className="overflow-hidden rounded-[16px] border border-[#e5d9c6] bg-white shadow-[0_8px_24px_-18px_rgba(31,27,24,0.2)]">
          <ul className="divide-y divide-[#f1e8d9]">
            {manuals.map((m) => {
              const badge = docBadge(m.doc_type);
              const sizeStr = formatBytes(m.file_size_bytes);
              const meta = [m.pages > 0 ? `${m.pages} pages` : '', sizeStr].filter(Boolean).join(' · ');
              const isWiring = m.doc_type === 'wiring';
              const isBase = m.doc_type === 'base';

              return (
                <li
                  key={m.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#fdfaf5] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#e5d8c3] bg-[#faf5ec] text-[var(--site-primary)]">
                      {isWiring ? (
                        <BoltIcon className="h-4.5 w-4.5" aria-hidden="true" />
                      ) : isBase ? (
                        <WrenchScrewdriverIcon className="h-4.5 w-4.5" aria-hidden="true" />
                      ) : (
                        <DocumentTextIcon className="h-4.5 w-4.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={href(`/manuals/${m.slug}`)}
                        className="block truncate text-sm font-bold text-[var(--site-ink)] hover:text-[var(--site-primary)] hover:underline"
                      >
                        {m.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                          {m.language === 'CN' ? '中文 CN' : 'English EN'}
                        </span>
                        <span className="font-mono font-semibold text-[var(--site-ink)]">{m.model_code}</span>
                        {meta ? <span className="font-mono text-[var(--site-muted)]">· {meta}</span> : null}
                      </div>
                    </div>
                  </div>

                  <div className="grid shrink-0 grid-cols-2 gap-2 pl-12 sm:flex sm:items-center sm:pl-0">
                    <a
                      href={m.preview_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[var(--site-ink)] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--site-primary)]"
                    >
                      <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View PDF</span>
                    </a>
                    <a
                      href={m.download_url}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#dfd2be] bg-white px-3.5 py-2 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
                    >
                      <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download</span>
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <div className="rounded-[16px] border border-dashed border-[#dfd2be] bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fdf6e4] text-amber-800">
            <DocumentTextIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-[var(--site-ink)]">
            No purchased engine manuals yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--site-muted)] sm:text-sm">
            Whenever you purchase a supported engine kit (such as TOYAN or HOWIN models), its official PDF manuals and wiring diagrams appear here automatically — and are also emailed after checkout.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={href('/manuals')}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-[var(--site-primary)] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--site-primary-strong)]"
            >
              <span>Search Official Manuals Library</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href={href('/blog')}
              className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#dfd2be] bg-[#faf5ec] px-4 py-2.5 text-xs font-bold text-[var(--site-ink)] hover:border-[var(--site-ink)]"
            >
              <BookOpenIcon className="h-4 w-4 text-[var(--site-primary)]" aria-hidden="true" />
              <span>Read Workshop Guides</span>
            </Link>
          </div>
        </div>
      )}

      {/* Workshop Guides Cross-Link */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          href={href('/manuals')}
          className="group flex items-center justify-between gap-3 rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-colors hover:border-[var(--site-primary)]/60"
        >
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--site-primary)]">Public Library</p>
            <h3 className="mt-1 text-sm font-extrabold text-[var(--site-ink)]">Browse All Model Manuals</h3>
            <p className="mt-0.5 text-xs text-[var(--site-muted)]">Search by model code (V800, L400, L200, S100, L6-210…)</p>
          </div>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--site-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" />
        </Link>
        <Link
          href={href('/blog')}
          className="group flex items-center justify-between gap-3 rounded-[16px] border border-[#e5d9c6] bg-white p-4 transition-colors hover:border-[var(--site-primary)]/60"
        >
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">Technical Guides</p>
            <h3 className="mt-1 text-sm font-extrabold text-[var(--site-ink)]">Wiring, Fuel Mix &amp; Carb Tuning</h3>
            <p className="mt-0.5 text-xs text-[var(--site-muted)]">Step-by-step first-start and troubleshooting guides</p>
          </div>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-[var(--site-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--site-primary)]" />
        </Link>
      </div>
    </AccountShell>
  );
}
