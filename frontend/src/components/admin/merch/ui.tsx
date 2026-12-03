import type { ReactNode } from 'react';
import type { useAdminI18n } from '@/lib/admin-i18n';
import { fromLocalInput, toLocalInput } from './merch-utils';

export const inputCls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';
export const labelCls = 'mb-1 block text-sm font-medium text-gray-700';

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-800">
      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}>
        <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
      {label}
    </label>
  );
}

export function Card({ title, desc, children, right }: { title: string; desc?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {desc ? <p className="mt-0.5 text-sm text-gray-500">{desc}</p> : null}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}


type T = ReturnType<typeof useAdminI18n>['t'];

export function ScheduleFields({ t, starts, ends, onChange }: { t: T; starts: string | null; ends: string | null; onChange: (s: string | null, e: string | null) => void }) {
  return (
    <>
      <div>
        <label className={labelCls}>{t('merch.startsAt', { en: 'Starts (optional)', zh: '开始时间（可选）' })}</label>
        <input type="datetime-local" className={inputCls} value={toLocalInput(starts)} onChange={(e) => onChange(fromLocalInput(e.target.value), ends)} />
      </div>
      <div>
        <label className={labelCls}>{t('merch.endsAt', { en: 'Ends (optional)', zh: '结束时间（可选）' })}</label>
        <input type="datetime-local" className={inputCls} value={toLocalInput(ends)} onChange={(e) => onChange(starts, fromLocalInput(e.target.value))} />
        <p className="mt-1 text-xs text-gray-400">{t('merch.tz', { en: 'Times use your computer’s time zone.', zh: '时间按你电脑的时区填写。' })}</p>
      </div>
    </>
  );
}
