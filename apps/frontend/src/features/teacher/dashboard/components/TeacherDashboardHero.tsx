/** Top of the dashboard: greets the teacher and shows the one thing to do next. */
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/features/auth/queries';
import { describeDaysAgo } from '@/lib/date-helper';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { GradingArt } from '../../assignments/components/GradingArt';
import { TeacherDeskArt } from '../../components/TeacherDeskArt';
import { gradingPath } from '../model/grading-path';
import { getNextStep, sortByNextStep } from '../model/next-step';
import type {
  TeacherDashboardDelivery,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';

function greetingForHour(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const actionClass = 'shrink-0 max-sm:w-full';

/** The white card on the banner: what it is about, and one button. */
function NextStepCard({
  picture,
  hint,
  title,
  detail,
  action,
}: {
  picture?: ReactNode;
  hint: string;
  title: string;
  detail: string;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-white p-4 text-neutral-900 sm:flex-row sm:items-center sm:gap-4 sm:py-3">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {picture}
        <div className="min-w-0">
          <p className="text-sm text-neutral-600">{hint}</p>
          <h2 className="line-clamp-2 text-lg leading-snug font-semibold wrap-anywhere">{title}</h2>
          <p className="text-sm wrap-anywhere text-neutral-600">{detail}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

interface HeroQueries {
  toGrade: UseQueryResult<TeacherToGradeResponse>;
  deliveries: UseQueryResult<TeacherDashboardDelivery[]>;
  attention: UseQueryResult<TeacherStudentsAttentionResponse>;
}

/** Grading first, then a class that waits for the teacher, then students who fell behind. */
function useNextStep({ toGrade, deliveries, attention }: HeroQueries): {
  sentence?: string;
  step?: ReactNode;
  loading?: boolean;
  /** Work waits for a grade. */
  grading?: boolean;
} {
  const returnState = useReturnState();
  // Without a delivery there is nothing to do. The page says so below.
  if (deliveries.data?.length === 0) return {};
  if (toGrade.isPending) return { loading: true };
  // The To grade panel shows the error.
  if (!toGrade.data) return {};

  // The list starts with the work that has waited longest.
  const first = toGrade.data.assignments.at(0);
  if (first) {
    const { total } = toGrade.data;
    return {
      grading: true,
      sentence: `${plural(total, 'submission')} ${total === 1 ? 'is' : 'are'} waiting for you.`,
      step: (
        <NextStepCard
          hint={`Waiting longest: since ${describeDaysAgo(first.oldestSubmittedAt)}`}
          title={first.assignmentTitle}
          detail={`${first.deliveryLabel} · ${first.courseTitle} · ${first.waitingCount.toLocaleString()} to grade`}
          action={
            <ButtonLink
              to={gradingPath(first)}
              state={returnState}
              className={actionClass}
              aria-label={`Start grading: ${first.assignmentTitle}`}
            >
              Start grading
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          }
        />
      ),
    };
  }

  // Wait, or "all caught up" would flash before the next thing to do.
  if (deliveries.isPending || attention.isPending) return { loading: true };
  for (const delivery of sortByNextStep(deliveries.data ?? [])) {
    const step = getNextStep(delivery);
    if (!delivery.subscriptionActive || !step?.action) continue;
    return {
      sentence: 'Nothing to grade. One of your classes is waiting.',
      step: (
        <NextStepCard
          hint="Your next step"
          title={`${delivery.label} · ${delivery.courseTitle}`}
          detail={step.note}
          action={
            <ButtonLink to={step.action.to} className={actionClass}>
              {step.action.label}
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          }
        />
      ),
    };
  }

  const behind = attention.data?.total ?? 0;
  if (behind > 0) {
    const students = attention.data?.items.slice(0, 3) ?? [];
    return {
      sentence: 'Nothing to grade. Some students could use your help.',
      step: (
        <NextStepCard
          picture={
            <span className="flex shrink-0 -space-x-3">
              {students.map((student) => (
                <AvatarInitial
                  key={`${student.studentId}-${student.deliveryId}`}
                  name={student.studentName}
                  colorId={student.studentId}
                  className="ring-2 ring-white"
                />
              ))}
            </span>
          }
          hint="Your next step"
          title={`${plural(behind, 'student')} to check`}
          detail="Overdue work, or no lesson completed for 14 days."
          action={
            <Button
              className={actionClass}
              onClick={() => {
                document.getElementById('teacher-dashboard-attention-title')?.focus();
              }}
            >
              See students
              <ArrowRight aria-hidden="true" />
            </Button>
          }
        />
      ),
    };
  }
  // Only say all is well when every list behind it has loaded.
  const allLoaded = deliveries.data !== undefined && attention.data !== undefined;
  return {
    sentence: allLoaded
      ? "You're all caught up. Nothing is waiting to be graded."
      : 'Nothing to grade.',
  };
}

export function TeacherDashboardHero(queries: HeroQueries) {
  const name = useSession()?.name.trim() ?? 'Teacher';
  const { sentence, step, loading, grading = false } = useNextStep(queries);

  return (
    <header className="relative isolate overflow-hidden rounded-lg bg-teal-200 text-neutral-900">
      <div className="flex flex-col gap-3 p-4 sm:px-6 sm:py-5 xl:max-w-xl">
        {/* Leaves the top right corner to the picture on tablets. */}
        <div className="md:max-xl:pr-60">
          <h1
            id="teacher-dashboard-title"
            tabIndex={-1}
            className="text-xl font-semibold wrap-anywhere sm:text-2xl"
          >
            {greetingForHour(new Date().getHours())}, {name}
          </h1>
          {/* Keeps its height while loading, so the page does not jump. */}
          <p className="mt-1 min-h-6 text-base font-medium">{sentence}</p>
        </div>
        {loading ? <Skeleton label="Loading your next step" className="h-24 bg-white/60" /> : step}
      </div>
      {/* The same pictures for every subject. */}
      {grading ? (
        <GradingArt className="absolute top-3 right-4 w-56 max-md:hidden xl:top-1/2 xl:right-6 xl:w-80 xl:-translate-y-1/2" />
      ) : (
        // Stands on the bottom edge of the banner.
        <TeacherDeskArt className="absolute right-8 bottom-0 w-48 max-lg:hidden" />
      )}
    </header>
  );
}
