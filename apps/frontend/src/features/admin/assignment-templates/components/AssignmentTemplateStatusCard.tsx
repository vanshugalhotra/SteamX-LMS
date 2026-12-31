import { Archive, Copy, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { cardClass } from '@/components/ui/card-styles';
import type { AssignmentTemplate } from '@/features/assignments/model/types';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { TemplateStatusBadge } from './TemplateStatusBadge';

const DESCRIPTIONS = {
  DRAFT: 'Only admins can see it.',
  ACTIVE: "Teachers can copy it. New copies use your changes. Copies already made don't change.",
  ARCHIVED: "Read-only. Teachers can't make new copies. Copies already made still work.",
} as const;

/** Beside the edit form. A status change applies at once, without saving the form. */
export function AssignmentTemplateStatusCard({
  template,
  canReactivate,
  disabled,
  onStatusChange,
}: {
  template: AssignmentTemplate;
  /** False when an archived assignment has unfinished questions. */
  canReactivate: boolean;
  disabled: boolean;
  onStatusChange: (status: 'ACTIVE' | 'ARCHIVED') => void;
}) {
  const { status, deliveryCount = 0 } = template;
  return (
    <section aria-labelledby="assignment-status-title" className={cn(cardClass, 'sm:p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2
          id="assignment-status-title"
          className="font-sans text-base font-semibold text-neutral-900"
        >
          Status
        </h2>
        <TemplateStatusBadge status={status} />
      </div>
      <p className="mt-2 text-sm text-neutral-600">{DESCRIPTIONS[status]}</p>
      <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-neutral-600">Used in</dt>
          <dd className="font-medium text-neutral-900">
            {deliveryCount > 0 ? plural(deliveryCount, 'delivery', 'deliveries') : 'Not used yet'}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-neutral-600">Last updated</dt>
          <dd className="font-medium text-neutral-900">
            {formatDate(template.updatedAt, 'en-GB')}
          </dd>
        </div>
      </dl>
      {status !== 'ARCHIVED' ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-4 w-full"
          disabled={disabled}
          onClick={() => {
            onStatusChange('ARCHIVED');
          }}
        >
          <Archive aria-hidden="true" />
          Archive
        </Button>
      ) : canReactivate ? (
        <Button
          type="button"
          className="mt-4 w-full"
          disabled={disabled}
          onClick={() => {
            onStatusChange('ACTIVE');
          }}
        >
          <RotateCcw aria-hidden="true" />
          Reactivate
        </Button>
      ) : (
        <ButtonLink
          to={`${PATHS.admin.assignmentTemplateNew}?copyFrom=${template.id}`}
          className="mt-4 w-full"
        >
          <Copy aria-hidden="true" />
          Duplicate
        </ButtonLink>
      )}
    </section>
  );
}
