/** Frame of every printed report: who and what it is about, then the tables. Needs no colour. */
import type { ReactNode } from 'react';
import type { Delivery } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';

export const reportTableClass = 'w-full border-collapse text-left';
export const reportHeadClass = 'border border-black px-2 py-1 align-bottom font-semibold';
export const reportCellClass = 'border border-black px-2 py-1 align-top wrap-anywhere';

export function ReportFacts({
  facts,
  className,
}: {
  facts: [label: string, value: string][];
  className?: string;
}) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-8 gap-y-1', className)}>
      {facts.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="shrink-0 font-semibold">{label}:</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportPage({
  title,
  delivery,
  facts,
  children,
}: {
  title: string;
  delivery: Delivery;
  /** Added to the delivery's own facts. */
  facts: [label: string, value: string][];
  children: ReactNode;
}) {
  const teachers = delivery.activeTeachers.map(({ name }) => name).join(', ');
  return (
    <article className="space-y-5">
      <header className="space-y-3 border-b-2 border-black pb-4">
        <div className="flex items-baseline justify-between gap-6">
          <p className="text-base font-semibold wrap-anywhere">{delivery.schoolName}</p>
          <p className="shrink-0">STEAMX</p>
        </div>
        <h1 className="text-xl font-semibold wrap-anywhere text-black">{title}</h1>
        <ReportFacts
          facts={[
            ...facts,
            ['Course', delivery.course.title],
            ['Delivery', `${delivery.label}, ${delivery.academicYear}`],
            ...(teachers ? [['Teacher', teachers] satisfies [string, string]] : []),
            ['Printed on', formatDate(new Date().toISOString())],
          ]}
        />
      </header>
      {children}
    </article>
  );
}
