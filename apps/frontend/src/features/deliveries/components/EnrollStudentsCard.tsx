/** Picks students to enroll in a delivery. Used by admins and teachers; the page does the enrolling. */
import type { ReactNode } from 'react';
import { UsersRound } from 'lucide-react';
import { CourseTint } from '@/components/course/CourseTint';
import { AsyncMultiSelect } from '@/components/ui/async-multi-select';
import type { AsyncOption } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { MAX_DELIVERY_ENROLLMENT_BATCH_SIZE } from '../config/deliveries.config';
import { useEnrollableStudentSearch } from '../queries';

interface EnrollStudentsCardProps {
  deliveryId: string;
  description: string;
  selected: AsyncOption[];
  onSelectedChange: (students: AsyncOption[]) => void;
  onEnroll: () => void;
  onAddClass: () => void;
  isEnrolling: boolean;
  /** A change is being saved. */
  pending: boolean;
  /** The delivery takes no new students now. The page explains why. */
  locked: boolean;
  /** Background class in the course colour. */
  tint?: string;
  /** More ways to add students, next to "Add a whole class". */
  actions?: ReactNode;
}

export function EnrollStudentsCard({
  deliveryId,
  description,
  selected,
  onSelectedChange,
  onEnroll,
  onAddClass,
  isEnrolling,
  pending,
  locked,
  tint,
  actions,
}: EnrollStudentsCardProps) {
  const disabled = pending || locked;

  return (
    <section aria-label="Enroll students" className={cn(cardClass, tint && 'relative isolate')}>
      {tint && <CourseTint className={tint} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base font-semibold">Add students</h2>
          <p className="mt-0.5 text-sm text-neutral-600">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:w-full">
          <Button type="button" variant="secondary" disabled={disabled} onClick={onAddClass}>
            <UsersRound aria-hidden="true" />
            Add a whole class
          </Button>
          {actions}
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <AsyncMultiSelect
            aria-label="Search students to enroll"
            selectedLabel="Selected students"
            selectedOptions={selected}
            onChange={onSelectedChange}
            useSearch={useEnrollableStudentSearch}
            searchContext={deliveryId}
            maxSelected={MAX_DELIVERY_ENROLLMENT_BATCH_SIZE}
            placeholder="Search students by name or STEAMX ID"
            emptyText="No student to add. Inactive and already enrolled students are not listed."
            disabled={disabled}
            disableRemove={pending}
          />
        </div>
        <Button
          type="button"
          disabled={
            selected.length === 0 ||
            selected.length > MAX_DELIVERY_ENROLLMENT_BATCH_SIZE ||
            disabled
          }
          onClick={onEnroll}
        >
          {isEnrolling
            ? 'Enrolling…'
            : selected.length > 0
              ? `Enroll ${plural(selected.length, 'student')}`
              : 'Enroll students'}
        </Button>
      </div>
    </section>
  );
}
