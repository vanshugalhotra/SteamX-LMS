import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { useSession } from '@/features/auth/queries';
import {
  useTeacherDashboardAssignments,
  useTeacherDashboardDeliveries,
  useTeacherDashboardStudentsAttention,
  useTeacherDashboardToGrade,
} from '../queries';
import {
  DashboardPanel,
  DashboardPanelError,
  DashboardPanelLoading,
} from '../components/DashboardPanel';
import { TeacherDashboardAssignments } from '../components/TeacherDashboardAssignments';
import { TeacherDashboardAttention } from '../components/TeacherDashboardAttention';
import { TeacherDashboardDeliveries } from '../components/TeacherDashboardDeliveries';
import { TeacherDashboardToGrade } from '../components/TeacherDashboardToGrade';
import { usePageTitle } from '@/lib/use-page-title';

function greetingForHour(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function DashboardResource<T>({
  query,
  title,
  titleId,
  label,
  render,
}: {
  query: UseQueryResult<T>;
  title: string;
  titleId: string;
  label: string;
  render: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return render(query.data);
  return (
    <DashboardPanel title={title} titleId={titleId}>
      {query.isPending ? (
        <DashboardPanelLoading label={label} />
      ) : (
        <DashboardPanelError
          error={query.error}
          label={label}
          onRetry={() => {
            void query.refetch();
          }}
        />
      )}
    </DashboardPanel>
  );
}

export function TeacherDashboardPage() {
  usePageTitle('Dashboard');
  const profile = useSession();
  const deliveriesQuery = useTeacherDashboardDeliveries();
  const toGradeQuery = useTeacherDashboardToGrade();
  const assignmentsQuery = useTeacherDashboardAssignments();
  const attentionQuery = useTeacherDashboardStudentsAttention();
  const nowHour = new Date().getHours();
  const teacherName = profile?.name.trim() ?? 'Teacher';

  return (
    <section
      className="mx-auto w-full max-w-7xl space-y-6"
      aria-labelledby="teacher-dashboard-title"
    >
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[13px] font-semibold text-gray-600">Dashboard</p>
          <h1
            id="teacher-dashboard-title"
            tabIndex={-1}
            className="text-[26px] font-bold tracking-tight text-brand-navy sm:text-[30px]"
          >
            {greetingForHour(nowHour)}, {teacherName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">
            What is waiting to be graded, who needs help, and how your deliveries are going.
          </p>
        </div>
      </header>

      {deliveriesQuery.data?.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="You have no active deliveries"
          description="Ask your STEAMX admin to add you to one."
        />
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
            <DashboardResource
              query={toGradeQuery}
              title="To grade"
              titleId="teacher-dashboard-to-grade-title"
              label="submissions to grade"
              render={(data) => <TeacherDashboardToGrade data={data} />}
            />
            <DashboardResource
              query={attentionQuery}
              title="Students needing attention"
              titleId="teacher-dashboard-attention-title"
              label="students needing attention"
              render={(data) => <TeacherDashboardAttention data={data} />}
            />
          </div>
          <DashboardResource
            query={assignmentsQuery}
            title="Assignments"
            titleId="teacher-dashboard-assignments-title"
            label="assignments"
            render={(data) => <TeacherDashboardAssignments data={data} />}
          />
          <DashboardResource
            query={deliveriesQuery}
            title="My deliveries"
            titleId="teacher-dashboard-deliveries-title"
            label="deliveries"
            render={(data) => <TeacherDashboardDeliveries deliveries={data} />}
          />
        </>
      )}
    </section>
  );
}
