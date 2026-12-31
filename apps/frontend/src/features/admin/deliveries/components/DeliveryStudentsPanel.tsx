import { useState } from 'react';
import { GraduationCap, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { AsyncMultiSelect } from '@/components/ui/async-multi-select';
import type { AsyncOption } from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import { useEnrollableStudentSearch } from '@/features/deliveries/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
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

/** Adds totals to the status tabs. They don't follow the search text. */
function useStatusTabs(deliveryId: string, current: DeliveryEnrollmentStatusFilter) {
  const params = { deliveryId, page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<DeliveryEnrollmentStatusFilter, number | undefined> = {
    ACTIVE: useDeliveryEnrollments({ ...params, status: 'ACTIVE' }).data?.total,
    REMOVED: useDeliveryEnrollments({ ...params, status: 'REMOVED' }).data?.total,
    COMPLETED: useDeliveryEnrollments({ ...params, status: 'COMPLETED' }).data?.total,
    ALL: useDeliveryEnrollments(params).data?.total,
  };
  return DELIVERY_ENROLLMENT_STATUS_FILTERS.filter(
    // Nothing in the app completes an enrollment yet, so this tab would always be empty.
    ({ value }) => value !== 'COMPLETED' || current === 'COMPLETED' || Boolean(totals.COMPLETED),
  ).map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function DeliveryStudentsPanel({ delivery }: { delivery: Delivery }) {
  const [selectedStudents, setSelectedStudents] = useState<AsyncOption[]>([]);
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const [addingClass, setAddingClass] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', DELIVERY_ENROLLMENT_STATUS_FILTERS);
  const tabs = useStatusTabs(delivery.id, status);
  const enrollments = useDeliveryEnrollments({
    deliveryId: delivery.id,
    page: list.page,
    limit: DELIVERY_ASSIGNMENTS_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
  });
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
      toast.success(`${name} is enrolled again`);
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
    <div className="space-y-6">
      <UnsavedChangesGuard
        when={selectedStudents.length > 0 && !pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      {blockReason && <Alert variant="warning">{blockReason}</Alert>}

      <section aria-label="Enroll students" className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-base font-semibold">Add students</h2>
            <p className="mt-0.5 text-sm text-neutral-600">
              Pick students one by one, or add a whole class. They see only the lessons a teacher
              has released.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            className="max-sm:w-full"
            disabled={pending || enrollLocked}
            onClick={() => {
              setAddingClass(true);
            }}
          >
            <UsersRound aria-hidden="true" />
            Add a whole class
          </Button>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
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
        </div>
      </section>

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Students in this delivery" className="space-y-4">
        <h2 className="text-base font-semibold">Students in this delivery</h2>
        <FilterBar
          tabs={
            <ListToolbar
              variant="tabs"
              filters={tabs}
              filter={status}
              onFilterChange={(next) => {
                setStatus(next);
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
            placeholder="Search by name or SteamX ID"
            maxLength={LIST_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
        </FilterBar>
        <ListResults data={enrollments.data} isRefreshing={false} onPageChange={list.setPage}>
          <DataTable
            columns={columns}
            rows={enrollments.data?.items}
            getRowId={(enrollment) => enrollment.id}
            isPending={enrollments.isPending}
            isError={enrollments.isError}
            onRetry={() => void enrollments.refetch()}
            emptyMessage={
              list.q ? (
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
                  plain={status !== 'ACTIVE'}
                  title={DELIVERY_ENROLLMENT_EMPTY_TEXT[status]}
                />
              )
            }
            error={enrollments.error}
            loadingLabel="Loading students"
          />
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
      <ConfirmDialog
        open={removing !== null}
        tone="danger"
        title={`Remove ${removing?.name ?? 'this student'} from ${delivery.displayName}?`}
        description="They lose access to this delivery. Their submitted work is kept, and you can re-enroll them later."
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
