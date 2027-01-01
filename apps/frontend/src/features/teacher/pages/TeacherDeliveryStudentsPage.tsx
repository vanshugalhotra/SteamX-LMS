import { useState } from 'react';
import { GraduationCap, UserPlus } from 'lucide-react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import type { AsyncOption } from '@/components/ui/async-select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { AddClassDialog } from '@/features/admin/deliveries/components/AddClassDialog';
import { DELIVERY_ASSIGNMENTS_PAGE_SIZE } from '@/features/admin/deliveries/config/deliveries.config';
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
import { useEnrollmentStatusTabs } from '@/features/admin/deliveries/use-enrollment-status-tabs';
import { EnrollStudentsCard } from '@/features/deliveries/components/EnrollStudentsCard';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import {
  useDelivery,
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
import { usePageTitle } from '@/lib/use-page-title';

function StudentsRoster({ delivery }: { delivery: Delivery }) {
  const deliveryId = delivery.id;
  const locked = isDeliveryBlocked(delivery);
  const colors = COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)];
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
  const tabs = useEnrollmentStatusTabs(deliveryId, statusFilter);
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
    barClass: colors.bar,
    pending,
    onRemove: setRemoveTarget,
    onResetPassword: canResetPassword ? setResetTarget : undefined,
  });
  const tableState = {
    isPending: shown.isPending,
    isError: shown.isError,
    error: shown.error,
    onRetry: () => void shown.refetch(),
    emptyMessage: q ? (
      <ListEmptyState
        icon={GraduationCap}
        plural="students"
        description=""
        hasFilters
        onClearFilters={() => {
          list.setSearch('');
        }}
      />
    ) : (
      <EmptyState
        icon={GraduationCap}
        plain={statusFilter !== 'ACTIVE'}
        title={DELIVERY_ENROLLMENT_EMPTY_TEXT[statusFilter]}
        description={
          statusFilter === 'ACTIVE' && !locked
            ? 'Add the first ones above. They will see the lessons you release.'
            : undefined
        }
      />
    ),
    loadingLabel: 'Loading students',
  };

  return (
    <div className="space-y-6">
      <UnsavedChangesGuard
        when={selected.length > 0 && !pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      <EnrollStudentsCard
        deliveryId={deliveryId}
        description="Pick students or add a whole class. Create a student only if they have no account."
        selected={selected}
        onSelectedChange={(students) => {
          setSelected(students);
          setActionError(null);
        }}
        onEnroll={() => void enrollSelected()}
        onAddClass={() => {
          setAddingClass(true);
        }}
        isEnrolling={enrollStudents.isPending}
        pending={pending}
        locked={locked}
        tint={colors.sky}
        actions={
          <ButtonLink to={PATHS.teacher.deliveryStudentNew(deliveryId)} variant="secondary">
            <UserPlus aria-hidden="true" />
            Create student
          </ButtonLink>
        }
      />

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Students in this delivery" className="space-y-4">
        <h2 className="text-base font-semibold">Students in this delivery</h2>
        <FilterBar
          tabs={
            <ListToolbar
              filters={tabs}
              filter={statusFilter}
              onFilterChange={(filter) => {
                setStatusFilter(filter);
                setActionError(null);
              }}
              filterLabel="Filter by enrollment status"
            />
          }
        >
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            label="Search students in this delivery"
            placeholder="Search by name or STEAMX ID"
            maxLength={LIST_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
          {showProgress && (
            <SortSelect options={STUDENT_PROGRESS_SORT_OPTIONS} value={sort} onChange={setSort} />
          )}
        </FilterBar>
        <ListResults data={shown.data} isRefreshing={false} onPageChange={list.setPage}>
          {showProgress ? (
            <DataTable
              {...tableState}
              columns={progressColumns}
              rows={progress.data?.items}
              getRowId={(student) => student.id}
              getRowLink={(student) => PATHS.teacher.deliveryStudent(deliveryId, student.id)}
              rowLinkState={returnState}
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
  usePageTitle('Students', delivery?.label ?? 'My deliveries');
  const loadError = getLoadError(deliveryQuery);

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryQuery.isPending) {
    content = (
      <div role="status" aria-label="Loading students" className="space-y-6">
        <Skeleton className="h-40" />
        <Skeleton className="h-80" />
      </div>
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
      isPending={deliveryQuery.isPending}
      subtitle="See how students are doing, and manage who is enrolled."
      tips={TIPS}
    >
      {content}
    </TeacherDeliveryLayout>
  );
}
