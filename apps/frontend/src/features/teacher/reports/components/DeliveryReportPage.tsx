/** What the three teacher reports share: the delivery's details on top, and how a result looks. */
import type { ReactNode } from 'react';
import { ReportPage, type ReportFact } from '@/components/ReportPage';
import type { Delivery } from '@/features/deliveries/model/types';
import { cn } from '@/lib/utils';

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

export function DeliveryReportPage({
  title,
  subtitle,
  delivery,
  facts = [],
  children,
}: {
  title: string;
  subtitle: string;
  delivery: Delivery;
  /** Added before the delivery's own facts. */
  facts?: ReportFact[];
  children: ReactNode;
}) {
  const teachers = delivery.activeTeachers.map(({ name }) => name).join(', ');

  return (
    <ReportPage
      schoolName={delivery.schoolName}
      title={title}
      subtitle={subtitle}
      facts={[
        ...facts,
        ['Course', delivery.course.title],
        ['Delivery', `${delivery.label}, ${delivery.academicYear}`],
        ...(teachers ? [['Teacher', teachers] satisfies ReportFact] : []),
      ]}
    >
      {children}
    </ReportPage>
  );
}
