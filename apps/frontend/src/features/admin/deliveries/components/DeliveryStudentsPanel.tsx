import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import {
  useEnrollmentActions,
  type EnrolledStudent,
} from '@/features/deliveries/use-enrollment-actions';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import type { AsyncOption } from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionError } from '@/components/ui/error-state';
import { EnrollStudentsCard } from '@/features/deliveries/components/EnrollStudentsCard';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import type { Delivery } from '@/features/deliveries/model/types';
import { getDeliveryEnrollmentBlockReason } from '../model/rules';
import { DELIVERY_PEOPLE_PAGE_SIZE } from '@/features/deliveries/config/deliveries.config';
import {
  DELIVERY_ENROLLMENT_EMPTY_TEXT,
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  getDeliveryEnrollmentColumns,
} from '@/features/deliveries/config/delivery-students.config';
import { useDeliveryEnrollments } from '@/features/deliveries/queries';
import { useEnrollmentStatusTabs } from '@/features/deliveries/use-enrollment-status-tabs';
import { AddClassDialog } from '@/features/deliveries/components/AddClassDialog';

export function DeliveryStudentsPanel({ delivery }: { delivery: Delivery }) {
  const [selectedStudents, setSelectedStudents] = useState<AsyncOption[]>([]);
  const [addingClass, setAddingClass] = useState(false);
  const [removing, setRemoving] = useState<EnrolledStudent | null>(null);
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', DELIVERY_ENROLLMENT_STATUS_FILTERS);
  const tabs = useEnrollmentStatusTabs(delivery.id, status);
  const enrollments = useDeliveryEnrollments({
    deliveryId: delivery.id,
    page: list.page,
    limit: DELIVERY_PEOPLE_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
  });
  const blockReason = getDeliveryEnrollmentBlockReason(delivery);
  const locked = blockReason !== null;
  const actions = useEnrollmentActions(delivery.id, locked);

  const enrollSelected = async () => {
    if (await actions.enroll(selectedStudents)) setSelectedStudents([]);
  };

  const confirmRemove = async () => {
    if (!removing) return;
    await actions.remove(removing);
    setRemoving(null);
  };

  const columns = getDeliveryEnrollmentColumns({
    ...actions,
    locked,
    onRemove: setRemoving,
    onReactivate: (student) => void actions.reactivate(student),
  });
  return (
    <div className="space-y-6">
      <UnsavedChangesGuard
        when={selectedStudents.length > 0 && !actions.pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      {blockReason && <Alert variant="warning">{blockReason}</Alert>}

      <EnrollStudentsCard
        deliveryId={delivery.id}
        description="Pick students one by one, or add a whole class. They see only the lessons a teacher has released."
        selected={selectedStudents}
        onSelectedChange={(students) => {
          setSelectedStudents(students);
          actions.clearFailure();
        }}
        onEnroll={() => void enrollSelected()}
        onAddClass={() => {
          setAddingClass(true);
        }}
        isEnrolling={actions.isEnrolling}
        pending={actions.pending}
        locked={locked}
      />

      {actions.failure && <ActionError failure={actions.failure} />}

      <section aria-label="Students in this delivery" className="space-y-4">
        <h2 className="text-base font-semibold">Students in this delivery</h2>
        <FilterBar
          tabs={
            <ListToolbar
              filters={tabs}
              filter={status}
              onFilterChange={(next) => {
                setStatus(next);
                actions.clearFailure();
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
        pending={actions.isRemoving}
        pendingLabel="Removing…"
        onConfirm={() => {
          void confirmRemove();
        }}
        onCancel={() => {
          setRemoving(null);
        }}
      />
    </div>
  );
}
