import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { ListResults } from '@/components/list/ListResults';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { AsyncMultiSelect } from '@/components/ui/async-multi-select';
import type { AsyncOption } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { AddClassDialog } from '@/features/admin/deliveries/components/AddClassDialog';
import {
  DELIVERY_ASSIGNMENTS_PAGE_SIZE,
  MAX_DELIVERY_ENROLLMENT_BATCH_SIZE,
} from '@/features/admin/deliveries/config/deliveries.config';
import {
  DELIVERY_ENROLLMENT_EMPTY_TEXT,
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  getDeliveryEnrollmentColumns,
} from '@/features/admin/deliveries/config/delivery-students.config';
import { getPageAfterRemoval } from '@/features/admin/deliveries/model/rules';
import {
  useDeliveryEnrollments,
  useEnrollDeliveryStudents,
  useRemoveDeliveryStudent,
} from '@/features/admin/deliveries/queries';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import {
  useDelivery,
  useEnrollableStudentSearch,
  useInvalidateStudentProgress,
  useStudentProgressList,
} from '@/features/deliveries/queries';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { TeacherDeliveryLayout } from '../components/TeacherDeliveryLayout';
import {
  getStudentProgressColumns,
  STUDENT_PROGRESS_SORT_OPTIONS,
} from '../deliveries/config/student-progress.config';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { ResetCredentialDialog } from '@/features/admin/users/components/ResetCredentialDialog';
import { ButtonLink } from '@/components/ui/button-link';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';

function StudentsRoster({ delivery }: { delivery: Delivery }) {
  const deliveryId = delivery.id;
  const locked = isDeliveryBlocked(delivery);
  // The backend only lets a teacher reset passwords through an active delivery.
  const canResetPassword = delivery.status === 'ACTIVE';
  const [resetTarget, setResetTarget] = useState<{
    id: string;
    name: string;
    steamxId: string;
  } | null>(null);
  const [selected, setSelected] = useState<AsyncOption[]>([]);
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const [addingClass, setAddingClass] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  // In the URL, so coming back from a student's page keeps the search and page.
  const list = useUrlListParams();
  const returnState = useReturnState();
  const { q, page } = list;
  const [statusFilter, setStatusFilter] = list.option('status', DELIVERY_ENROLLMENT_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', STUDENT_PROGRESS_SORT_OPTIONS);
  // Progress only matters for students taking the delivery now; the other tabs show enrollments.
  const showProgress = statusFilter === 'ACTIVE';
  const listParams = { deliveryId, page, limit: DELIVERY_ASSIGNMENTS_PAGE_SIZE, q };
  const progress = useStudentProgressList({ ...listParams, sort }, showProgress);
  const enrollments = useDeliveryEnrollments(
    { ...listParams, status: statusFilter === 'ALL' ? undefined : statusFilter },
    !showProgress,
  );
  const shown = showProgress ? progress : enrollments;
  const invalidateProgress = useInvalidateStudentProgress(deliveryId);
  const enrollStudents = useEnrollDeliveryStudents();
  const removeStudent = useRemoveDeliveryStudent();
  const pending = enrollStudents.isPending || removeStudent.isPending;
  const enrollDisabled = pending || locked;

  const enroll = async (students: AsyncOption[]) => {
    setActionError(null);
    try {
      return await enrollStudents.mutateAsync({
        deliveryId,
        body: { studentIds: students.map((student) => student.value) },
      });
    } catch (error) {
      setActionError(describeEnrollmentFailure(error, students));
      return null;
    }
  };

  const enrollSelected = async () => {
    if (selected.length === 0 || enrollDisabled) return;
    const counts = await enroll(selected);
    if (!counts) return;
    setSelected([]);
    toast.success(
      selected.length === 1 && counts.enrolled === 1
        ? `${selected[0].label} added`
        : describeEnrollmentCounts(counts),
    );
  };

  const reactivate = async (studentId: string) => {
    if (enrollDisabled) return;
    const name =
      enrollments.data?.items.find((item) => item.studentId === studentId)?.name ?? 'Student';
    const counts = await enroll([{ value: studentId, label: name }]);
    if (counts) toast.success(`${name} is enrolled again`);
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    const total = shown.data?.total;
    setActionError(null);
    try {
      await removeStudent.mutateAsync({ deliveryId, studentId: removeTarget.id });
      // On "All" the removed student stays in the list, so the page does not shrink.
      if (total !== undefined && statusFilter !== 'ALL') {
        list.setPage(getPageAfterRemoval(page, total, DELIVERY_ASSIGNMENTS_PAGE_SIZE), {
          replace: true,
        });
      }
      toast.success(`${removeTarget.name} removed`);
    } catch (error) {
      setActionError({ error });
    } finally {
      setRemoveTarget(null);
    }
  };

  const removingId = removeStudent.isPending ? removeStudent.variables.studentId : null;
  const enrollmentColumns = getDeliveryEnrollmentColumns(
    (studentId) => {
      const row = enrollments.data?.items.find((item) => item.studentId === studentId);
      if (row) setRemoveTarget({ id: studentId, name: row.name });
    },
    (studentId) => void reactivate(studentId),
    pending,
    removingId,
    enrollStudents.isPending ? enrollStudents.variables.body.studentIds[0] : null,
    locked,
    canResetPassword
      ? (studentId) => {
          const row = enrollments.data?.items.find((item) => item.studentId === studentId);
          if (row) setResetTarget({ id: studentId, name: row.name, steamxId: row.steamxId });
        }
      : undefined,
  );

  const progressColumns = getStudentProgressColumns({
    deliveryId,
    returnState,
    pending,
    removingId,
    onRemove: setRemoveTarget,
    onResetPassword: canResetPassword ? setResetTarget : undefined,
  });
  const tableState = {
    isPending: shown.isPending,
    isError: shown.isError,
    error: shown.error,
    onRetry: () => void shown.refetch(),
    emptyMessage: q
      ? 'No students match your search'
      : DELIVERY_ENROLLMENT_EMPTY_TEXT[statusFilter],
    loadingLabel: 'Loading students',
  };

  return (
    <div className="space-y-5">
      <UnsavedChangesGuard
        when={selected.length > 0 && !pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      <section aria-label="Enroll students" className="rounded-2xl bg-gray-50 p-4">
        <h2 className="text-sm font-semibold">Add students</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <AsyncMultiSelect
              aria-label="Search students to enroll"
              selectedLabel="Selected students"
              selectedOptions={selected}
              onChange={(options) => {
                setSelected(options);
                setActionError(null);
              }}
              useSearch={useEnrollableStudentSearch}
              searchContext={deliveryId}
              maxSelected={MAX_DELIVERY_ENROLLMENT_BATCH_SIZE}
              placeholder="Search students by name or SteamX ID"
              emptyText="No student to add. Inactive and already enrolled students are not listed."
              disabled={enrollDisabled}
              disableRemove={pending}
            />
          </div>
          <Button
            type="button"
            disabled={selected.length === 0 || enrollDisabled}
            onClick={() => void enrollSelected()}
          >
            {enrollStudents.isPending
              ? 'Enrolling…'
              : selected.length > 0
                ? `Enroll ${String(selected.length)} student${selected.length === 1 ? '' : 's'}`
                : 'Enroll students'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={enrollDisabled}
            onClick={() => {
              setAddingClass(true);
            }}
          >
            Add class
          </Button>
          <ButtonLink to={PATHS.teacher.deliveryStudentNew(deliveryId)} variant="secondary">
            Create student
          </ButtonLink>
        </div>
      </section>

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Enrolled students" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold">
            Students{shown.data ? ` (${String(shown.data.total)})` : ''}
          </h2>
          <ListToolbar
            variant="segmented"
            filters={DELIVERY_ENROLLMENT_STATUS_FILTERS}
            filter={statusFilter}
            onFilterChange={(filter) => {
              setStatusFilter(filter);
              setActionError(null);
            }}
            filterLabel="Filter by enrollment status"
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <SearchBox
              value={list.search}
              onChange={list.setSearch}
              label="Search enrolled students"
              placeholder="Search by name or SteamX ID"
              maxLength={LIST_SEARCH_MAX_LENGTH}
            />
          </div>
          {showProgress && (
            <SortSelect options={STUDENT_PROGRESS_SORT_OPTIONS} value={sort} onChange={setSort} />
          )}
        </div>
        <ListResults data={shown.data} isRefreshing={false} onPageChange={list.setPage}>
          {showProgress ? (
            <DataTable
              {...tableState}
              columns={progressColumns}
              rows={progress.data?.items}
              getRowId={(student) => student.id}
            />
          ) : (
            <DataTable
              {...tableState}
              columns={enrollmentColumns}
              rows={enrollments.data?.items}
              getRowId={(enrollment) => enrollment.id}
            />
          )}
        </ListResults>
      </section>

      {addingClass && (
        <AddClassDialog
          delivery={delivery}
          onClose={() => {
            setAddingClass(false);
          }}
        />
      )}

      {resetTarget && (
        <ResetCredentialDialog
          user={resetTarget}
          open
          onSuccess={() => void invalidateProgress()}
          onClose={() => {
            setResetTarget(null);
          }}
        />
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        tone="danger"
        title={`Remove ${removeTarget?.name ?? 'this student'}?`}
        description="They lose access to this delivery now. Their work and grades are kept, and come back if you enroll them again. You can't reset their password from here while they are removed."
        confirmLabel="Remove student"
        pending={removeStudent.isPending}
        pendingLabel="Removing…"
        onConfirm={() => void confirmRemove()}
        onCancel={() => {
          if (!removeStudent.isPending) setRemoveTarget(null);
        }}
      />
    </div>
  );
}

const TIPS = [
  'Search before you create a student. Duplicate accounts can’t be merged.',
  'The average counts graded work only. Missing work doesn’t lower it.',
  'Students who join late may see older work as overdue. Tell them which to do.',
  'Removing a student hides the course from them. Their work is kept.',
];

export function TeacherDeliveryStudentsPage() {
  const { id = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const delivery = deliveryQuery.data;
  const loadError = getLoadError(deliveryQuery);

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryQuery.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery details…
      </p>
    );
  } else if (loadError) {
    content = (
      <RecordError
        resource="Delivery"
        error={loadError}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void deliveryQuery.refetch()}
      />
    );
  } else if (!delivery) {
    content = <Alert>Delivery details could not be loaded.</Alert>;
  } else {
    content = <StudentsRoster key={id} delivery={delivery} />;
  }

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery}
      subtitle="See how students are doing, and manage who is enrolled."
      tips={TIPS}
    >
      {content}
    </TeacherDeliveryLayout>
  );
}
