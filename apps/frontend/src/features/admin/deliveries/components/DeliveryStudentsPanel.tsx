import { useState } from 'react';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { AsyncMultiSelect } from '@/components/ui/async-multi-select';
import type { AsyncOption } from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { Pagination } from '@/components/ui/pagination';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import { useEnrollableStudentSearch } from '@/features/deliveries/queries';
import { useListParams } from '@/lib/use-list-params';
import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
import type { Delivery } from '../model/types';
import { getDeliveryEnrollmentBlockReason } from '../model/rules';
import {
  DELIVERY_ASSIGNMENTS_PAGE_SIZE,
  MAX_DELIVERY_ENROLLMENT_BATCH_SIZE,
} from '../config/deliveries.config';
import {
  DELIVERY_ENROLLMENT_EMPTY_TEXT,
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  getDeliveryEnrollmentColumns,
  type DeliveryEnrollmentStatusFilter,
} from '../config/delivery-students.config';
import {
  useDeliveryEnrollments,
  useEnrollDeliveryStudents,
  useRemoveDeliveryStudent,
} from '../queries';
import { AddClassDialog } from './AddClassDialog';

export function DeliveryStudentsPanel({ delivery }: { delivery: Delivery }) {
  const [selectedStudents, setSelectedStudents] = useState<AsyncOption[]>([]);
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const [addingClass, setAddingClass] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const {
    search,
    setSearch,
    q,
    filter: statusFilter,
    setFilter: setStatusFilter,
    page,
    setPage,
  } = useListParams<DeliveryEnrollmentStatusFilter>('ACTIVE');
  const enrollments = useDeliveryEnrollments({
    deliveryId: delivery.id,
    page,
    limit: DELIVERY_ASSIGNMENTS_PAGE_SIZE,
    q,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
  });
  // Removing or reactivating the last row of a page leaves the page past the end.
  const lastPage = enrollments.data
    ? Math.max(1, Math.ceil(enrollments.data.total / enrollments.data.limit))
    : undefined;
  if (lastPage !== undefined && page > lastPage) setPage(lastPage);
  const enrollStudents = useEnrollDeliveryStudents();
  const removeStudent = useRemoveDeliveryStudent();
  const pending = enrollStudents.isPending || removeStudent.isPending;
  const blockReason = getDeliveryEnrollmentBlockReason(delivery);
  const enrollLocked = blockReason !== null;

  const enroll = async () => {
    if (
      selectedStudents.length === 0 ||
      selectedStudents.length > MAX_DELIVERY_ENROLLMENT_BATCH_SIZE ||
      pending ||
      enrollLocked
    ) {
      return;
    }
    setActionError(null);
    try {
      const counts = await enrollStudents.mutateAsync({
        deliveryId: delivery.id,
        body: { studentIds: selectedStudents.map((student) => student.value) },
      });
      setSelectedStudents([]);
      toast.success(describeEnrollmentCounts(counts));
    } catch (error) {
      setActionError(describeEnrollmentFailure(error, selectedStudents));
    }
  };

  const remove = async (id: string) => {
    setActionError(null);
    try {
      await removeStudent.mutateAsync({ deliveryId: delivery.id, studentId: id });
      toast.success('Student removed');
    } catch (error) {
      setActionError({ error });
    } finally {
      setRemoving(null);
    }
  };

  const reactivate = async (id: string) => {
    const name = enrollments.data?.items.find((item) => item.studentId === id)?.name ?? 'Student';
    if (enrollLocked) return;
    setActionError(null);
    try {
      await enrollStudents.mutateAsync({ deliveryId: delivery.id, body: { studentIds: [id] } });
      toast.success(`${name} is active again`);
    } catch (error) {
      setActionError({ error });
    }
  };

  const columns = getDeliveryEnrollmentColumns(
    (id) => {
      const row = enrollments.data?.items.find((item) => item.studentId === id);
      if (row) setRemoving({ id, name: row.name });
    },
    (id) => void reactivate(id),
    pending,
    removeStudent.isPending ? removeStudent.variables.studentId : null,
    enrollStudents.isPending ? enrollStudents.variables.body.studentIds[0] : null,
    enrollLocked,
  );
  return (
    <div className="space-y-5">
      <UnsavedChangesGuard
        when={selectedStudents.length > 0 && !pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      {blockReason && <Alert>{blockReason}</Alert>}

      <section aria-label="Enroll students" className="rounded-2xl bg-neutral-50 p-4">
        <h2 className="text-sm font-semibold">Add students</h2>
        <p className="mt-0.5 text-sm text-neutral-600">
          Students see only the lessons a teacher has released.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <AsyncMultiSelect
              aria-label="Search students to enroll"
              selectedLabel="Selected students"
              selectedOptions={selectedStudents}
              onChange={(options) => {
                setSelectedStudents(options);
                setActionError(null);
              }}
              useSearch={useEnrollableStudentSearch}
              searchContext={delivery.id}
              maxSelected={MAX_DELIVERY_ENROLLMENT_BATCH_SIZE}
              placeholder="Search students by name or SteamX ID"
              emptyText="No student to add. Inactive and already enrolled students are not listed."
              disabled={pending || enrollLocked}
              disableRemove={pending}
            />
          </div>
          <Button
            type="button"
            disabled={
              selectedStudents.length === 0 ||
              selectedStudents.length > MAX_DELIVERY_ENROLLMENT_BATCH_SIZE ||
              pending ||
              enrollLocked
            }
            onClick={() => void enroll()}
          >
            {enrollStudents.isPending
              ? 'Enrolling…'
              : selectedStudents.length > 0
                ? `Enroll ${String(selectedStudents.length)} student${selectedStudents.length === 1 ? '' : 's'}`
                : 'Enroll students'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending || enrollLocked}
            onClick={() => {
              setAddingClass(true);
            }}
          >
            Add class
          </Button>
        </div>
      </section>

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Enrolled students" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold">
            Enrolled students{enrollments.data ? ` (${String(enrollments.data.total)})` : ''}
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
        <SearchBox
          value={search}
          onChange={setSearch}
          label="Search enrolled students"
          placeholder="Search by name or SteamX ID"
          maxLength={LIST_SEARCH_MAX_LENGTH}
        />
        <DataTable
          columns={columns}
          rows={enrollments.data?.items}
          getRowId={(enrollment) => enrollment.id}
          isPending={enrollments.isPending}
          isError={enrollments.isError}
          onRetry={() => void enrollments.refetch()}
          emptyMessage={
            q ? 'No students match your search' : DELIVERY_ENROLLMENT_EMPTY_TEXT[statusFilter]
          }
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
      {addingClass && (
        <AddClassDialog
          delivery={delivery}
          onClose={() => {
            setAddingClass(false);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        tone="danger"
        title={`Remove ${removing?.name ?? 'this student'} from ${delivery.displayName}?`}
        description="They lose access to this delivery. Their submitted work is kept, and you can reactivate them later."
        confirmLabel="Remove student"
        pending={removeStudent.isPending}
        pendingLabel="Removing…"
        onConfirm={() => {
          if (removing) void remove(removing.id);
        }}
        onCancel={() => {
          setRemoving(null);
        }}
      />
    </div>
  );
}
