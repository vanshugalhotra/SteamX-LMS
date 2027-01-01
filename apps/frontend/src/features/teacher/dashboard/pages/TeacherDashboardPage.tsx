import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { usePageTitle } from '@/lib/use-page-title';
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
import { TeacherDashboardHero } from '../components/TeacherDashboardHero';
import { TeacherDashboardTiles } from '../components/TeacherDashboardTiles';
import { TeacherDashboardToGrade } from '../components/TeacherDashboardToGrade';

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
  const deliveriesQuery = useTeacherDashboardDeliveries();
  const toGradeQuery = useTeacherDashboardToGrade();
  const assignmentsQuery = useTeacherDashboardAssignments();
  const attentionQuery = useTeacherDashboardStudentsAttention();

  return (
    <section
      className="mx-auto w-full max-w-7xl space-y-6"
      aria-labelledby="teacher-dashboard-title"
    >
      <TeacherDashboardHero
        toGrade={toGradeQuery}
        deliveries={deliveriesQuery}
        attention={attentionQuery}
      />

      {deliveriesQuery.data?.length === 0 ? (
        <EmptyState
          icon={Inbox}
          heading="h2"
          title="You have no active deliveries"
          description="Ask your STEAMX admin to add you to one."
        />
      ) : (
        <>
          <TeacherDashboardTiles
            toGrade={toGradeQuery}
            assignments={assignmentsQuery}
            attention={attentionQuery}
          />
          <div className="grid gap-6 xl:grid-cols-5 xl:items-start">
            <div className="min-w-0 xl:col-span-3">
              <DashboardResource
                query={toGradeQuery}
                title="To grade"
                titleId="teacher-dashboard-to-grade-title"
                label="submissions to grade"
                render={(data) => <TeacherDashboardToGrade data={data} />}
              />
            </div>
            <div className="min-w-0 xl:col-span-2">
              <DashboardResource
                query={attentionQuery}
                title="Students to check"
                titleId="teacher-dashboard-attention-title"
                label="students needing attention"
                render={(data) => <TeacherDashboardAttention data={data} />}
              />
            </div>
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
