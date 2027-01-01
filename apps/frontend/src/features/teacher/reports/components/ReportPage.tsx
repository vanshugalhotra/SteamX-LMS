/** Shared look of every printed report: letterhead, key numbers, then tables. Readable without colour. */
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import type { Delivery } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';

type Fact = [label: string, value: string];

export const reportTableClass = 'w-full border-collapse border-b border-neutral-400 text-left';
export const reportHeadClass =
  'border-y border-neutral-400 bg-neutral-100 px-2 py-1.5 align-bottom font-semibold text-neutral-900';
export const reportCellClass = 'border-t border-neutral-300 px-2 py-1.5 align-top wrap-anywhere';

/** The result in a table. Grades and missing work stand out from work that is still on its way. */
export function ReportResult({
  label,
  graded,
  missing,
}: {
  label: string;
  graded: boolean;
  missing: boolean;
}) {
  return (
    <span
      className={cn(
        graded && 'font-semibold text-neutral-900',
        missing && 'font-semibold text-danger-ink',
        !graded && !missing && 'text-neutral-600',
      )}
    >
      {label}
    </span>
  );
}

/** The key numbers, side by side above the table. */
export function ReportSummary({ items }: { items: Fact[] }) {
  return (
    <dl className="print-together flex divide-x divide-neutral-300 rounded-lg border border-neutral-400">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0 flex-1 px-3 py-2">
          <dt className="text-xs text-neutral-600">{label}</dt>
          <dd className="text-base font-semibold text-neutral-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportPage({
  title,
  subtitle,
  delivery,
  facts = [],
  children,
}: {
  /** Who or what the report is about. */
  title: string;
  /** The kind of report. */
  subtitle: string;
  delivery: Delivery;
  /** Added before the delivery's own facts. */
  facts?: Fact[];
  children: ReactNode;
}) {
  const teachers = delivery.activeTeachers.map(({ name }) => name).join(', ');
  const allFacts: Fact[] = [
    ...facts,
    ['Course', delivery.course.title],
    ['Delivery', `${delivery.label}, ${delivery.academicYear}`],
    ...(teachers ? [['Teacher', teachers] satisfies Fact] : []),
    ['Printed on', formatDate(new Date().toISOString())],
  ];

  return (
    <article className="space-y-5 text-neutral-800">
      <header className="space-y-4">
        <div className="flex items-center justify-between gap-6 border-b-2 border-secondary pb-3">
          <p className="min-w-0 text-base font-semibold wrap-anywhere text-neutral-900">
            {delivery.schoolName}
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
