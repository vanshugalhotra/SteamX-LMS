import { BookOpen, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { StatsCard } from '@/components/ui/stats-card';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
  type SortDirection,
} from '@/components/ui/table';
import { Demo, GallerySection, State, StateGrid } from './gallery-layout';
import { SAMPLE_STUDENTS, type SampleStudent } from './sample-data';

type SortKey = 'name' | 'progress';

const LIST_COLUMNS: DataTableColumn<SampleStudent>[] = [
  {
    key: 'name',
    header: 'Student',
    width: '2fr',
    cell: (row) => (
      <span className="flex items-center gap-3">
        <AvatarInitial name={row.name} size="sm" />
        <span className="font-medium text-neutral-900">{row.name}</span>
      </span>
    ),
  },
  { key: 'class', header: 'Class', cell: (row) => row.className, mobileLabel: true },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => <StatusBadge status={row.active ? 'Active' : 'Inactive'} />,
  },
];

function SortableTableDemo() {
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'name',
    direction: 'asc',
  });
  const [selected, setSelected] = useState<Set<string>>(new Set(['2']));
  const [dense, setDense] = useState(false);

  const rows = [...SAMPLE_STUDENTS].sort((a, b) => {
    const order = sort.key === 'name' ? a.name.localeCompare(b.name) : a.progress - b.progress;
    return sort.direction === 'asc' ? order : -order;
  });

  const toggleSort = (key: SortKey) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const toggleRow = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = selected.size === rows.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-600">
          {rows.length} students · {selected.size} selected · second row pinned to hover
        </p>
        <Switch label="Dense rows" checked={dense} onCheckedChange={setDense} />
      </div>
      <Table dense={dense}>
        <thead>
          <tr>
            <TableHeaderCell className="w-12">
              <Checkbox
                label="Select all students"
                hideLabel
                checked={allSelected}
                indeterminate={selected.size > 0 && !allSelected}
                onChange={() => {
                  setSelected(allSelected ? new Set() : new Set(rows.map((row) => row.id)));
                }}
                className="min-h-0 py-0"
              />
            </TableHeaderCell>
            <TableHeaderCell
              sort={sort.key === 'name' ? sort.direction : undefined}
              onSort={() => {
                toggleSort('name');
              }}
            >
              Student
            </TableHeaderCell>
            <TableHeaderCell>SteamX ID</TableHeaderCell>
            <TableHeaderCell>Course</TableHeaderCell>
            <TableHeaderCell
              sort={sort.key === 'progress' ? sort.direction : undefined}
              onSort={() => {
                toggleSort('progress');
              }}
            >
              Progress
            </TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <TableRow
              key={row.id}
              selected={selected.has(row.id)}
              data-preview={index === 1 ? 'hover' : undefined}
            >
              <TableCell>
                <Checkbox
                  label={`Select ${row.name}`}
                  hideLabel
                  checked={selected.has(row.id)}
                  onChange={() => {
                    toggleRow(row.id);
                  }}
                  className="min-h-0 py-0"
                />
              </TableCell>
              <TableCell className="font-medium text-neutral-900">{row.name}</TableCell>
              <TableCell className="font-mono text-xs">{row.steamxId}</TableCell>
              <TableCell>{row.course}</TableCell>
              <TableCell className="min-w-40">
                <Progress value={row.progress} label={`${row.name} progress`} showValue />
              </TableCell>
              <TableCell>
                <StatusBadge status={row.active ? 'Active' : 'Inactive'} />
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function DataSection() {
  const [page, setPage] = useState(2);

  return (
    <GallerySection
      id="data"
      title="Data display"
      description="Tables, lists and the states every list page needs: loading, empty, error."
    >
      <Demo title="Table: sortable headers, selection, hover, dense">
        <SortableTableDemo />
      </Demo>

      <Demo title="Card list (DataTable): rows, loading, empty, error" className="space-y-8">
        <DataTable
          columns={LIST_COLUMNS}
          rows={SAMPLE_STUDENTS.slice(0, 3)}
          getRowId={(row) => row.id}
          isPending={false}
          isError={false}
          onRetry={() => undefined}
          emptyMessage="No students yet. Add your first student."
          errorMessage="We couldn't load students."
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <State label="Loading">
            <div className="w-full">
              <DataTable
                columns={LIST_COLUMNS}
                rows={undefined}
                getRowId={(row) => row.id}
                isPending
                isError={false}
                onRetry={() => undefined}
                emptyMessage=""
                errorMessage=""
                loadingLabel="Loading students"
              />
            </div>
          </State>
          <State label="Empty">
            <div className="w-full">
              <DataTable
                columns={LIST_COLUMNS}
                rows={[]}
                getRowId={(row) => row.id}
                isPending={false}
                isError={false}
                onRetry={() => undefined}
                emptyMessage="No students match “Rohan”. Try another name or clear the filters."
                errorMessage=""
              />
            </div>
          </State>
          <State label="Error">
            <div className="w-full">
              <DataTable
                columns={LIST_COLUMNS}
                rows={undefined}
                getRowId={(row) => row.id}
                isPending={false}
                isError
                onRetry={() => undefined}
                emptyMessage=""
                errorMessage="We couldn't load students. Check your connection and try again."
              />
            </div>
          </State>
        </div>
      </Demo>

      <Demo title="Pagination" className="space-y-2">
        <Pagination page={1} limit={20} total={0} onPageChange={() => undefined} />
        <Pagination page={page} limit={20} total={87} onPageChange={setPage} />
        <Pagination page={5} limit={20} total={87} onPageChange={() => undefined} />
      </Demo>

      <Demo title="Badges and status" className="space-y-6">
        <StateGrid className="lg:grid-cols-6">
          <State label="neutral">
            <Badge>Grade 7 A</Badge>
          </State>
          <State label="success">
            <Badge variant="success">Submitted</Badge>
          </State>
          <State label="warning">
            <Badge variant="warning">Due tomorrow</Badge>
          </State>
          <State label="danger">
            <Badge variant="danger">Overdue</Badge>
          </State>
          <State label="info">
            <Badge variant="info">New</Badge>
          </State>
          <State label="accent">
            <Badge variant="accent">Lesson complete</Badge>
          </State>
        </StateGrid>
        <div>
          <p className="mb-2 text-xs text-neutral-500">
            Status words: one style each, everywhere (StatusBadge)
          </p>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status="Active" />
            <StatusBadge status="Inactive" />
            <StatusBadge status="Draft" />
            <StatusBadge status="Published" />
            <StatusBadge status="Archived" />
            <StatusBadge status="Expired" />
          </div>
        </div>
      </Demo>

      <Demo title="Avatar, progress and stats" className="space-y-8">
        <div className="flex flex-wrap items-center gap-4">
          <AvatarInitial name="Meera Nair" size="sm" />
          <AvatarInitial name="Rohan Gupta" />
          <AvatarInitial name="Saanvi Kulkarni" size="lg" />
          <AvatarInitial name="Priya Menon" size="lg" />
        </div>
        <div className="grid max-w-xl gap-4">
          <Progress value={0} label="Not started" showValue />
          <Progress value={35} label="Robotics Foundations progress" showValue />
          <Progress value={100} label="Completed" showValue />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatsCard label="Students" value={1284} hint="Across 12 schools" />
          <StatsCard label="Active courses" value={18} tone="teal" />
          <StatsCard label="Due this week" value={7} tone="yellow" />
          <StatsCard label="Needs grading" value={23} tone="coral" />
          <StatsCard label="Loading" value={undefined} isPending />
        </div>
      </Demo>

      <Demo title="Skeleton and empty state" className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="space-y-4">
          <EmptyState
            icon={UserPlus}
            title="No students yet"
            description="Students you add to this class will appear here with their SteamX IDs."
            action={<Button>Add your first student</Button>}
          />
          <EmptyState
            icon={BookOpen}
            title="No lessons released"
            description="Your teacher hasn't released a lesson in this course yet. Check back soon."
          />
        </div>
      </Demo>
    </GallerySection>
  );
}
