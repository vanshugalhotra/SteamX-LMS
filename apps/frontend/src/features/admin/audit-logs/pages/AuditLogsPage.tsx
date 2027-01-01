import { useState } from 'react';
import { History, School } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { FilterSelect } from '@/components/list/FilterSelect';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { AsyncSelect } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { useAnySchoolSearch, useSchoolNames } from '@/features/admin/schools/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { AuditLogDialog } from '../components/AuditLogDialog';
import { PeriodFilter } from '../components/PeriodFilter';
import { getAuditLogColumns } from '../config/audit-log-columns';
import { AUDIT_LOGS_PAGE_SIZE, EVENT_FILTERS, TARGET_FILTERS } from '../config/audit-logs.config';
import { periodDays, PERIODS, type Period } from '../model/audit-period';
import type { AuditEvent, AuditLog, AuditLogListParams } from '../model/types';
import { useAuditLogs } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'Added, Modified and Deleted are about the record itself. Removing a student from a delivery modifies the delivery.',
  'Sign-ins, page views and student work are not recorded.',
  'Entries can’t be edited, and are kept for at least 2 years.',
  'Permanently deleting a school’s data also deletes its entries here.',
];

/** Adds totals to the tabs. They follow the other filters but not the search text. */
function useEventTabs(scope: Omit<AuditLogListParams, 'page' | 'limit' | 'q' | 'event'>) {
  const params = { ...scope, page: 1, limit: 1, q: '' };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<AuditEvent | 'ALL', number | undefined> = {
    ALL: useAuditLogs(params).data?.total,
    added: useAuditLogs({ ...params, event: 'added' }).data?.total,
    modified: useAuditLogs({ ...params, event: 'modified' }).data?.total,
    deleted: useAuditLogs({ ...params, event: 'deleted' }).data?.total,
  };
  return EVENT_FILTERS.map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function AuditLogsPage() {
  usePageTitle('Audit Log');
  const [opened, setOpened] = useState<AuditLog | null>(null);
  const list = useUrlListParams();
  const [event, setEvent] = list.option('event', EVENT_FILTERS);
  const [targetType, setTargetType] = list.option('type', TARGET_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [targetId, setTargetId] = list.id('targetId');
  const [period] = list.option('period', PERIODS);
  const [customFrom, setCustomFrom] = list.day('from');
  const [customTo, setCustomTo] = list.day('to');
  const days = period === 'CUSTOM' ? { from: customFrom, to: customTo } : periodDays(period);
  const scope = {
    targetType: targetType === 'ALL' ? undefined : targetType,
    schoolId: schoolId || undefined,
    targetId: targetId || undefined,
    fromDay: days.from || undefined,
    toDay: days.to || undefined,
  };
  const tabs = useEventTabs(scope);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useAuditLogs({
    ...scope,
    page: list.page,
    limit: AUDIT_LOGS_PAGE_SIZE,
    q: list.q,
    event: event === 'ALL' ? undefined : event,
  });
  const schoolNames = useSchoolNames();
  // The newest entry has the current name. Rows of the previous filter may still be on screen.
  const recordName = data?.items.find((entry) => entry.target.id === targetId)?.target.name;

  const changePeriod = (next: Period) => {
    // Custom dates start from the days already on screen.
    const { from, to } = next === 'CUSTOM' ? days : { from: '', to: '' };
    list.update({ period: next === 'ANY' ? '' : next, from, to });
  };

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Audit log"
        description="See who changed what, and when. Covers changes made by admins and teachers."
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={tabs}
            filter={event}
            onFilterChange={setEvent}
            filterLabel="Filter by action"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by person, STEAMX ID or record"
          label="Search the audit log"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <FilterSelect
          label="Filter by type of record"
          options={TARGET_FILTERS}
          value={targetType}
          onChange={setTargetType}
        />
        <div className="w-full sm:max-w-48">
          <AsyncSelect
            aria-label="Filter by school"
            icon={School}
            value={schoolId}
            onChange={setSchoolId}
            useSearch={useAnySchoolSearch}
            initialLabel={schoolNames.get(schoolId)}
            placeholder="All schools"
          />
        </div>
        <PeriodFilter
          period={period}
          from={customFrom}
          to={customTo}
          onPeriodChange={changePeriod}
          onFromChange={setCustomFrom}
          onToChange={setCustomTo}
        />
      </FilterBar>

      {targetId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary-tint px-4 py-3 text-sm text-primary-dark">
          <p className="flex min-w-0 items-center gap-2 wrap-anywhere">
            <History className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Showing the history of{' '}
              {recordName ? <strong className="font-semibold">{recordName}</strong> : 'one record'}
            </span>
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setTargetId('');
            }}
          >
            Show all records
          </Button>
        </div>
      )}

      <ListResults
        label="Audit log"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        <DataTable
          columns={getAuditLogColumns(schoolNames, setOpened)}
          rows={data?.items}
          getRowId={(entry) => entry.id}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          emptyMessage={
            <ListEmptyState
              icon={History}
              plural="changes"
              description="Changes made by admins and teachers appear here."
              hasFilters={
                list.q !== '' ||
                event !== 'ALL' ||
                targetType !== 'ALL' ||
                period !== 'ANY' ||
                schoolId !== '' ||
                targetId !== ''
              }
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading the audit log"
        />
      </ListResults>

      {opened && (
        <AuditLogDialog
          entry={opened}
          schoolNames={schoolNames}
          onSelect={setOpened}
          onShowHistory={() => {
            // Other filters could hide part of the record's history.
            list.update({
              targetId: opened.target.id,
              q: '',
              event: '',
              type: '',
              schoolId: '',
              period: '',
              from: '',
              to: '',
            });
          }}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
    </div>
  );
}
