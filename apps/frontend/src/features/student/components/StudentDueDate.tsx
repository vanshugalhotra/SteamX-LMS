import { ClipboardList } from 'lucide-react';
import { DateTile } from '@/components/DateTile';

/** The due date as a calendar page, red when overdue. Work without a due date gets an icon. */
export function StudentDueDate({ dueAt, overdue }: { dueAt: string | null; overdue: boolean }) {
  if (dueAt) return <DateTile date={new Date(dueAt)} overdue={overdue} />;
  return (
    <span
      aria-hidden="true"
      className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-border bg-white text-neutral-600"
    >
      <ClipboardList className="size-5" strokeWidth={1.75} />
    </span>
  );
}
