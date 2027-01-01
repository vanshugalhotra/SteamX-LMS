/** Shared look of every printed report: letterhead, key numbers, then tables. Readable without colour. */
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { formatDate } from '@/lib/date-helper';

/** `note` adds a small second line under a key number. */
export type ReportFact = [label: string, value: string, note?: string];

export const reportTableClass = 'w-full border-collapse border-b border-neutral-400 text-left';
export const reportHeadClass =
  'border-y border-neutral-400 bg-neutral-100 px-2 py-1.5 align-bottom font-semibold text-neutral-900';
export const reportCellClass = 'border-t border-neutral-300 px-2 py-1.5 align-top wrap-anywhere';

/** The key numbers, side by side above the table. */
export function ReportSummary({ items }: { items: ReportFact[] }) {
  return (
    <dl className="print-together flex divide-x divide-neutral-300 rounded-lg border border-neutral-400">
      {items.map(([label, value, note]) => (
        <div key={label} className="min-w-0 flex-1 px-3 py-2">
          <dt className="text-xs text-neutral-600">{label}</dt>
          <dd className="text-base font-semibold text-neutral-900">
            {value}
            {note && <span className="block text-xs font-normal text-neutral-600">{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportPage({
  schoolName,
  title,
  subtitle,
  facts,
  children,
}: {
  schoolName: string;
  /** Who or what the report is about. */
  title: string;
  /** The kind of report. */
  subtitle: string;
  /** Shown under the title, before the print date. */
  facts: ReportFact[];
  children: ReactNode;
}) {
  const allFacts: ReportFact[] = [...facts, ['Printed on', formatDate(new Date().toISOString())]];

  return (
    <article className="space-y-5 text-neutral-800">
      <header className="space-y-4">
        <div className="flex items-center justify-between gap-6 border-b-2 border-secondary pb-3">
          <p className="min-w-0 text-base font-semibold wrap-anywhere text-neutral-900">
            {schoolName}
          </p>
          <Logo className="w-32" />
        </div>
        <div>
          <h1 className="text-xl font-semibold wrap-anywhere">{title}</h1>
          <p className="mt-0.5 text-neutral-600">{subtitle}</p>
        </div>
        <dl className="grid grid-cols-3 gap-x-6 gap-y-3">
          {allFacts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-neutral-600">{label}</dt>
              <dd className="font-medium wrap-anywhere text-neutral-900">{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      {children}
    </article>
  );
}
