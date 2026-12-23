import { useState } from 'react';
import { ErrorState } from '@/components/ui/error-state';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ListToolbar } from '@/components/list/ListToolbar';
import { Alert } from '@/components/ui/alert';
import { AsyncMultiSelect } from '@/components/ui/async-multi-select';
import type { AsyncOption } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { DELIVERY_ASSIGNMENTS_PAGE_SIZE } from '@/features/admin/deliveries/config/deliveries.config';
import {
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  getDeliveryEnrollmentColumns,
  MAX_DELIVERY_ENROLLMENT_BATCH_SIZE,
  type DeliveryEnrollmentStatusFilter,
} from '@/features/admin/deliveries/config/delivery-students.config';
import {
  getDeliveryEnrollmentBlockReason,
  getPageAfterRemoval,
} from '@/features/admin/deliveries/model/rules';
import {
  useDeliveryEnrollments,
  useEnrollDeliveryStudents,
  useRemoveDeliveryStudent,
} from '@/features/admin/deliveries/queries';
import { useDelivery } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessageWithRef } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { TeacherDeliveryTabs } from '../components/TeacherDeliveryTabs';
import { useListParams } from '@/lib/use-list-params';
import { ResetCredentialDialog } from '@/features/admin/users/components/ResetCredentialDialog';
import { ButtonLink } from '@/components/ui/button-link';
import {
  useEnrollableStudentSearch,
  useInvalidateEnrollableStudents,
} from '../enrollments/queries';

function StudentsRoster({
  deliveryId,
  blockReason,
}: {
  deliveryId: string;
  blockReason: string | null;
}) {
  const [resetTarget, setResetTarget] = useState<{
    id: string;
    name: string;
    steamxId: string;
  } | null>(null);
  const [selected, setSelected] = useState<AsyncOption[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const {
    filter: statusFilter,
    setFilter: setStatusFilter,
    page,
    setPage,
  } = useListParams<DeliveryEnrollmentStatusFilter>('ACTIVE');
  const enrollments = useDeliveryEnrollments({
    deliveryId,
    page,
    limit: DELIVERY_ASSIGNMENTS_PAGE_SIZE,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
  });
  const enrollStudents = useEnrollDeliveryStudents();
  const removeStudent = useRemoveDeliveryStudent();
  const refreshPicker = useInvalidateEnrollableStudents();
  const locked = blockReason !== null;
  const pending = enrollStudents.isPending || removeStudent.isPending;
  const enrollDisabled = pending || locked;

  const enroll = async (studentIds: string[]) => {
    setActionError(null);
    try {
      const counts = await enrollStudents.mutateAsync({ deliveryId, body: { studentIds } });
      void refreshPicker();
      return counts;
    } catch (error) {
      setActionError(getErrorMessageWithRef(error));
      return null;
    }
  };

  const enrollSelected = async () => {
    if (selected.length === 0 || enrollDisabled) return;
    const counts = await enroll(selected.map((student) => student.value));
    if (!counts) return;
    setSelected([]);
    toast.success(
      `Enrollment results: ${String(counts.enrolled)} enrolled, ${String(counts.reactivated)} reactivated, ${String(counts.alreadyEnrolled)} already enrolled`,
    );
  };

  const reactivate = async (studentId: string) => {
    if (enrollDisabled) return;
    const counts = await enroll([studentId]);
    if (counts) {
      toast.success(counts.reactivated ? 'Student reactivated' : 'Student is already active');
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    const total = enrollments.data?.total;
    setActionError(null);
    try {
      await removeStudent.mutateAsync({ deliveryId, studentId: removeTarget.id });
      void refreshPicker();
      if (total !== undefined) {
        setPage(getPageAfterRemoval(page, total, DELIVERY_ASSIGNMENTS_PAGE_SIZE));
      }
      toast.success('Student removed');
    } catch (error) {
      setActionError(getErrorMessageWithRef(error));
    } finally {
      setRemoveTarget(null);
    }
  };

  const columns = getDeliveryEnrollmentColumns(
    (studentId) => {
      const row = enrollments.data?.items.find((item) => item.studentId === studentId);
      if (row) setRemoveTarget({ id: studentId, name: row.name });
    },
    (studentId) => void reactivate(studentId),
    pending,
    removeStudent.isPending ? removeStudent.variables.studentId : null,
    enrollStudents.isPending ? enrollStudents.variables.body.studentIds[0] : null,
    locked,
    (studentId) => {
      const row = enrollments.data?.items.find((item) => item.studentId === studentId);
      if (row) setResetTarget({ id: studentId, name: row.name, steamxId: row.steamxId });
    },
  );

  return (
    <div className="space-y-5">
      {blockReason && <Alert>{blockReason}</Alert>}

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
          <ButtonLink to={PATHS.teacher.deliveryStudentNew(deliveryId)} variant="outline">
            Create student
          </ButtonLink>
        </div>
        <p className="mt-2 text-xs text-gray-600" aria-live="polite">
          {String(selected.length)} selected (maximum {String(MAX_DELIVERY_ENROLLMENT_BATCH_SIZE)}).
          Only active students in this school who aren&apos;t already enrolled are listed.
        </p>
      </section>

      {actionError && <Alert>{actionError}</Alert>}

      <section aria-label="Enrolled students" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold">
            Students{enrollments.data ? ` (${String(enrollments.data.total)})` : ''}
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
        <DataTable
          columns={columns}
          rows={enrollments.data?.items}
          getRowId={(enrollment) => enrollment.id}
          isPending={enrollments.isPending}
          isError={enrollments.isError}
          onRetry={() => void enrollments.refetch()}
          emptyMessage="No students enrolled yet."
          error={enrollments.error}
          loadingLabel="Loading students"
        />
        {enrollments.data && enrollments.data.total > 0 && (
          <Pagination
            page={enrollments.data.page}
            limit={enrollments.data.limit}
            total={enrollments.data.total}
            onPageChange={setPage}
          />
        )}
      </section>

      {resetTarget && (
        <ResetCredentialDialog
          user={resetTarget}
          open
          onClose={() => {
            setResetTarget(null);
          }}
          onSuccess={() => undefined}
        />
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove student from delivery?"
        description={`${removeTarget?.name ?? 'This student'} will leave this delivery's roster and you will no longer be able to reset their password. You can find them in the picker and enroll them again later.`}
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

export function TeacherDeliveryStudentsPage() {
  const { id = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const delivery = deliveryQuery.data;

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryQuery.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery details…
      </p>
    );
  } else if (deliveryQuery.error) {
    const notFound = deliveryQuery.error instanceof ApiError && deliveryQuery.error.status === 404;
    content = (
      <div className="space-y-3">
        <ErrorState error={deliveryQuery.error} />
        {!notFound && (
          <Button variant="secondary" onClick={() => void deliveryQuery.refetch()}>
            Retry
          </Button>
        )}
      </div>
    );
  } else if (!delivery) {
    content = <Alert>Delivery details could not be loaded.</Alert>;
  } else {
    content = (
      <StudentsRoster deliveryId={id} blockReason={getDeliveryEnrollmentBlockReason(delivery)} />
    );
  }

  return (
    <FormPageLayout
      title={delivery ? `${delivery.displayName} — Students` : 'Students'}
      subtitle="Manage who is enrolled in this delivery."
      backTo={id ? PATHS.teacher.delivery(id) : PATHS.teacher.deliveries}
      backLabel="Delivery details"
      className="max-w-6xl"
      tabs={id ? <TeacherDeliveryTabs deliveryId={id} /> : undefined}
    >
      {content}
    </FormPageLayout>
  );
}
