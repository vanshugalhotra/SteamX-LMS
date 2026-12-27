import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getAssignmentStatus } from '../model/assignment-status';
import type { StudentAssignmentListItem } from '../queries';

export function StudentAssignmentList({ items }: { items: StudentAssignmentListItem[] }) {
  return (
    <ul className="grid gap-3" aria-label="Assignments">
      {items.map((item) => {
        const status = getAssignmentStatus(item);
        const anchor = [item.moduleTitle, item.lessonTitle].filter(Boolean).join(' · ');
        return (
          <li
            key={item.id}
            className={cn(
              'relative isolate flex items-start gap-4 rounded-3xl border border-gray-200 bg-white p-5 hover:bg-gray-50',
              status.group === 'TO_DO' && 'border-brand-navy',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-13 shrink-0 place-items-center rounded-2xl bg-coral-500 text-brand-navy max-sm:hidden',
                status.label === 'Overdue' && 'bg-magenta-100',
              )}
            >
              <ClipboardList className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <h2 className="min-w-0 wrap-break-word text-base font-semibold text-brand-navy">
                  <Link
                    to={PATHS.student.assignment(item.deliveryId, item.id)}
                    className={cn(stretchedLinkClass, 'after:rounded-3xl')}
                  >
                    {item.title}
                  </Link>
                </h2>
                <Badge variant={status.variant}>{status.label}</Badge>
              </div>
              <p className="mt-1 wrap-break-word text-sm text-gray-600">
                {item.courseTitle} · {item.sectionLabel}
              </p>
              {anchor && <p className="mt-0.5 wrap-break-word text-xs text-gray-600">{anchor}</p>}
              <p className="mt-2 text-sm font-medium text-gray-800">{status.line}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
