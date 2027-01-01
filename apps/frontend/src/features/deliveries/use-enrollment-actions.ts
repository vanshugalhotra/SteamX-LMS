/** Enrolling and removing students of one delivery, shared by the admin and teacher pages. */
import { useState } from 'react';
import { toast } from 'sonner';
import type { AsyncOption } from '@/components/ui/async-select';
import type { ActionFailure } from '@/components/ui/error-state';
import { describeEnrollmentCounts, describeEnrollmentFailure } from './model/enrollment-messages';
import { useEnrollDeliveryStudents, useRemoveDeliveryStudent } from './queries';

export interface EnrolledStudent {
  id: string;
  name: string;
}

/** `locked`: the delivery can't take students now. Removing still works. */
export function useEnrollmentActions(deliveryId: string, locked: boolean) {
  const enrollStudents = useEnrollDeliveryStudents();
  const removeStudent = useRemoveDeliveryStudent();
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const pending = enrollStudents.isPending || removeStudent.isPending;

  /** True when the students were enrolled. */
  const enroll = async (students: AsyncOption[]) => {
    if (students.length === 0 || pending || locked) return false;
    setFailure(null);
    try {
      const counts = await enrollStudents.mutateAsync({
        deliveryId,
        body: { studentIds: students.map((student) => student.value) },
      });
      toast.success(
        students.length === 1 && counts.enrolled === 1
          ? `${students[0].label} added`
          : describeEnrollmentCounts(counts),
      );
      return true;
    } catch (error) {
      setFailure(describeEnrollmentFailure(error, students));
      return false;
    }
  };

  const reactivate = async ({ id, name }: EnrolledStudent) => {
    if (pending || locked) return;
    setFailure(null);
    try {
      await enrollStudents.mutateAsync({ deliveryId, body: { studentIds: [id] } });
      toast.success(`${name} is enrolled again`);
    } catch (error) {
      setFailure({ error });
    }
  };

  const remove = async ({ id, name }: EnrolledStudent) => {
    setFailure(null);
    try {
      await removeStudent.mutateAsync({ deliveryId, studentId: id });
      toast.success(`${name} removed`);
    } catch (error) {
      setFailure({ error });
    }
  };

  return {
    enroll,
    reactivate,
    remove,
    failure,
    clearFailure: () => {
      setFailure(null);
    },
    pending,
    isEnrolling: enrollStudents.isPending,
    isRemoving: removeStudent.isPending,
    removingId: removeStudent.isPending ? removeStudent.variables.studentId : null,
    enrollingId: enrollStudents.isPending ? enrollStudents.variables.body.studentIds[0] : null,
  };
}
