import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { attachedToLabel, contentsLabel } from '@/features/assignments/model/labels';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function BundleAssignmentList({
  label,
  assignments,
  branch = false,
  showLink = false,
}: {
  label: string;
  assignments: AssignmentTemplateSummary[];
  /** Draws the list as branches of the lesson above it. */
  branch?: boolean;
  /** Adds the lesson or module, for lists that are not placed beside it. */
  showLink?: boolean;
}) {
  if (assignments.length === 0) return null;
  return (
    <ul aria-label={label} className={branch ? 'pb-2' : 'divide-y divide-border'}>
      {assignments.map((assignment) => (
        <li key={assignment.id} className={cn(branch && 'group/branch relative pr-2 pl-14')}>
          {branch && <BranchLine />}
          <div
            className={cn(
              'group relative isolate flex items-center gap-3 transition-colors hover:bg-neutral-50 motion-reduce:transition-none',
              branch ? 'rounded-lg px-2 py-1.5' : 'px-4 py-2.5',
            )}
          >
            <PortalIcon name="assignments" className={cn(!branch && 'w-9')} />
            <div className="min-w-0 flex-1">
              <Link
                to={PATHS.admin.assignmentTemplateEdit(assignment.id)}
                className={cn(
                  stretchedLinkClass,
                  // The card cuts off anything outside the row, so the focus ring goes inside.
                  'text-sm font-medium wrap-anywhere text-neutral-900 focus-visible:after:-outline-offset-2',
                )}
              >
                {assignment.title}
              </Link>
              <p className="text-xs wrap-anywhere text-neutral-600">
                Assignment · {contentsLabel(assignment)}
                {showLink && ` · Linked to ${attachedToLabel(assignment)}`}
              </p>
            </div>
            <ChevronRight
              className="size-4 shrink-0 text-neutral-400 transition-colors group-hover:text-neutral-700 motion-reduce:transition-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** From the middle of the lesson icon to the assignment, and on to the next one. */
function BranchLine() {
  return (
    <span aria-hidden="true">
      <span className="absolute top-0 left-8.5 h-1/2 w-5 border-b border-l border-neutral-300 group-last/branch:rounded-bl-lg" />
      <span className="absolute inset-y-0 left-8.5 border-l border-neutral-300 group-last/branch:hidden" />
    </span>
  );
}
