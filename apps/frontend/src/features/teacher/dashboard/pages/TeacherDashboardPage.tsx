import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { useSession } from '@/features/auth/queries';
import { PATHS } from '@/lib/paths';
import type {
  TeacherAssignmentsResponse,
  TeacherDashboardDelivery,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';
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
import { TeacherDashboardDeliveries } from '../components/TeacherDashboardDeliveries';
import {
  TeacherDashboardAssignments,
  TeacherDashboardAttention,
  TeacherDashboardToGrade,
} from '../components/TeacherDashboardLists';

function greetingForHour(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function MetricCard({
  label,
  value,
  href,
  destination,
  accent,
  icon,
}: {
  label: string;
  value: number | undefined;
  href: string;
  destination: string;
  accent: 'teal' | 'pink' | 'coral' | 'yellow';
  icon: 'deliveries' | 'students' | 'assignments' | 'dashboard';
}) {
  const accentClasses = {
    teal: { border: 'border-t-brand-secondary', iconBackground: 'bg-teal-100' },
    pink: { border: 'border-t-brand-tertiary', iconBackground: 'bg-magenta-100' },
    coral: { border: 'border-t-brand-coral', iconBackground: 'bg-coral-100' },
    yellow: { border: 'border-t-brand-accent', iconBackground: 'bg-yellow-100' },
  } as const;
  return (
    <Link
      to={href}
      aria-label={`${label}: ${value === undefined ? 'Not available' : value.toLocaleString()}. ${destination}`}
      className={`group flex min-h-44 min-w-0 flex-col rounded-2xl border border-gray-200 border-t-4 ${accentClasses[accent].border} bg-white p-5 shadow-sm outline-none transition-[box-shadow,border-color] hover:border-gray-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="max-w-44 text-[13px] font-medium leading-snug text-gray-600">{label}</span>
        <PortalIcon
          name={icon}
          className={`size-10 rounded-xl ${accentClasses[accent].iconBackground}`}
        />
      </span>
      <span className="mt-3 text-3xl font-bold leading-tight tracking-tight text-brand-navy">
        {value === undefined ? '—' : value.toLocaleString()}
      </span>
      <span className="mt-auto flex items-center gap-1 pt-3 text-xs text-gray-600 transition-colors group-hover:text-brand-navy">
        {destination}
        <span
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
        >
          →
        </span>
      </span>
    </Link>
  );
}

function AttentionMetricCard({ value }: { value: number | undefined }) {
  return (
    <a
      href="#teacher-dashboard-attention-title"
      aria-label={`Students needing attention: ${
        value === undefined ? 'Not available' : value.toLocaleString()
      }. See the list`}
      className="group flex min-h-44 min-w-0 flex-col rounded-2xl border border-gray-200 border-t-4 border-t-brand-accent bg-white p-5 shadow-sm outline-none transition-[box-shadow,border-color] hover:border-gray-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="max-w-44 text-[13px] font-medium leading-snug text-gray-600">
          Students needing attention
        </span>
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-yellow-100"
        >
          <CircleAlert className="size-5 text-brand-navy" />
        </span>
      </span>
      <span className="mt-3 text-3xl font-bold leading-tight tracking-tight text-brand-navy">
        {value === undefined ? '—' : value.toLocaleString()}
      </span>
      <span className="mt-auto flex items-center gap-1 pt-3 text-xs text-gray-600 transition-colors group-hover:text-brand-navy">
        See the list
        <span
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
        >
          →
        </span>
      </span>
    </a>
  );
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

function deliveryEnrollmentTotal(deliveries: TeacherDashboardDelivery[] | undefined) {
  return deliveries?.reduce((total, delivery) => total + delivery.enrolledStudents, 0);
}

export function TeacherDashboardPage() {
  const profile = useSession();
  const deliveriesQuery = useTeacherDashboardDeliveries();
  const toGradeQuery = useTeacherDashboardToGrade();
  const assignmentsQuery = useTeacherDashboardAssignments();
  const attentionQuery = useTeacherDashboardStudentsAttention();
  const deliveries = deliveriesQuery.data;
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
            Here is where your deliveries stand, what is waiting to be graded, and who needs
            support.
          </p>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Active deliveries"
          value={deliveries?.length}
          href={PATHS.teacher.deliveries}
          destination="My deliveries"
          accent="teal"
          icon="deliveries"
        />
        <MetricCard
          label="Active enrollments"
          value={deliveryEnrollmentTotal(deliveries)}
          href={PATHS.teacher.deliveries}
          destination="My deliveries"
          accent="pink"
          icon="students"
        />
        <MetricCard
          label="Submissions to grade"
          value={toGradeQuery.data?.total}
          href={PATHS.teacher.assignments}
          destination="Assignments"
          accent="coral"
          icon="assignments"
        />
        <AttentionMetricCard value={attentionQuery.data?.total} />
      </div>

      <DashboardResource
        query={deliveriesQuery}
        title="My deliveries"
        titleId="teacher-dashboard-deliveries-title"
        label="deliveries"
        render={(data) => <TeacherDashboardDeliveries deliveries={data} />}
      />

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <DashboardResource<TeacherToGradeResponse>
          query={toGradeQuery}
          title="To grade"
          titleId="teacher-dashboard-to-grade-title"
          label="submissions to grade"
          render={(data) => <TeacherDashboardToGrade data={data} />}
        />
        <DashboardResource<TeacherAssignmentsResponse>
          query={assignmentsQuery}
          title="Assignments"
          titleId="teacher-dashboard-assignments-title"
          label="assignments"
          render={(data) => <TeacherDashboardAssignments data={data} />}
        />
      </div>

      <DashboardResource<TeacherStudentsAttentionResponse>
        query={attentionQuery}
        title="Students needing attention"
        titleId="teacher-dashboard-attention-title"
        label="students needing attention"
        render={(data) => <TeacherDashboardAttention data={data} />}
      />
    </section>
  );
}
