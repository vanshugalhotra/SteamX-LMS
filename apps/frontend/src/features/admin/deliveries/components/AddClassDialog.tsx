/** Enrolls a whole class section at once, with a checkbox per student for the exceptions. */
import { useState } from 'react';
import { UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { AsyncSelect } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { useClassSectionSearch } from '@/features/admin/class-sections/queries';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import type { EnrollableStudent } from '@/features/deliveries/model/types';
import { useEnrollableClass } from '@/features/deliveries/queries';
import { plural } from '@/lib/plural';
import type { Delivery } from '../model/types';
import { useEnrollDeliveryStudents } from '../queries';

const PREVIOUS_ENROLLMENT_LABELS = {
  REMOVED: 'Removed earlier',
  COMPLETED: 'Completed earlier',
} as const;

/** Students who left the delivery start unticked, so nobody is brought back by accident. */
const isTickedAtFirst = (student: EnrollableStudent) => student.previousEnrollment === null;

/** Mount it only while it is open, so every opening starts empty. */
export function AddClassDialog({ delivery, onClose }: { delivery: Delivery; onClose: () => void }) {
  const [classSectionId, setClassSectionId] = useState('');
  /** Only what the admin changed. The rest keeps its first state. */
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const classStudents = useEnrollableClass(delivery.id, classSectionId);
  const enrollStudents = useEnrollDeliveryStudents();
  const pending = enrollStudents.isPending;

  const students = classStudents.data ?? [];
  const isTicked = (student: EnrollableStudent) => ticks[student.id] ?? isTickedAtFirst(student);
  const chosen = students.filter(isTicked);

  const enroll = async () => {
    setFailure(null);
    try {
      const counts = await enrollStudents.mutateAsync({
        deliveryId: delivery.id,
        body: { studentIds: chosen.map((student) => student.id) },
      });
      toast.success(describeEnrollmentCounts(counts));
      onClose();
    } catch (error) {
      setFailure(
        describeEnrollmentFailure(
          error,
          chosen.map((student) => ({ value: student.id, label: student.name })),
        ),
      );
    }
  };

  return (
    <Modal
      open
      icon={UsersRound}
      title="Add class"
      description="Adds today's students only. Students who join the class later must be added here."
      locked={pending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={pending}
            disabled={chosen.length === 0}
            onClick={() => void enroll()}
          >
            {pending
              ? 'Enrolling…'
              : chosen.length > 0
                ? `Enroll ${plural(chosen.length, 'student')}`
                : 'Enroll students'}
          </Button>
        </>
      }
    >
      {/* Leaves room for the class list, which would otherwise be cut off by the dialog. */}
      <div className="min-h-80">
        <FormField label="Class">
          {(aria) => (
            <AsyncSelect
              {...aria}
              value={classSectionId}
              onChange={(value) => {
                setClassSectionId(value);
                setTicks({});
                setFailure(null);
              }}
              useSearch={useClassSectionSearch}
              searchContext={delivery.schoolId}
              placeholder="Search classes"
              emptyText="No class found."
              disabled={pending}
            />
          )}
        </FormField>
        {classSectionId !== '' && classStudents.isPending && (
          <p role="status" className="text-sm text-neutral-600">
            Loading students…
          </p>
        )}
        {classStudents.isError && (
          <ErrorState error={classStudents.error} onRetry={() => void classStudents.refetch()} />
        )}
        {classStudents.isSuccess && students.length === 0 && (
          <p className="text-sm text-neutral-600">
            No student to add. Inactive and already enrolled students are not listed.
          </p>
        )}
        {students.length > 0 && (
          <>
            <Checkbox
              label={`${String(chosen.length)} of ${plural(students.length, 'student')} selected`}
              checked={chosen.length === students.length}
              indeterminate={chosen.length > 0 && chosen.length < students.length}
              disabled={pending}
              onChange={(event) => {
                const { checked } = event.target;
                setTicks(Object.fromEntries(students.map(({ id }) => [id, checked])));
              }}
            />
            <ul
              aria-label="Students in this class"
              className="max-h-64 overflow-y-auto rounded-lg border border-border px-3"
            >
              {students.map((student) => (
                <li key={student.id}>
                  <Checkbox
                    label={student.name}
                    description={[
                      student.steamxId,
                      student.previousEnrollment &&
                        PREVIOUS_ENROLLMENT_LABELS[student.previousEnrollment],
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    className="w-full"
                    checked={isTicked(student)}
                    disabled={pending}
                    onChange={(event) => {
                      setTicks({ ...ticks, [student.id]: event.target.checked });
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        {failure && <ActionError failure={failure} className="mt-3" />}
      </div>
    </Modal>
  );
}
