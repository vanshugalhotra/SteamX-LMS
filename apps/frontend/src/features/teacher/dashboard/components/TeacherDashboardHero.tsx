/** Top of the dashboard: greets the teacher and offers the one thing to do next. */
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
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

const actionClass = 'mt-4 rounded-full px-6 max-sm:w-full';

interface HeroQueries {
  toGrade: UseQueryResult<TeacherToGradeResponse>;
  deliveries: UseQueryResult<TeacherDashboardDelivery[]>;
  attention: UseQueryResult<TeacherStudentsAttentionResponse>;
}

/** Grading first, then a class that waits for the teacher, then students who fell behind. */
function useNextAction({ toGrade, deliveries, attention }: HeroQueries): {
  sentence?: ReactNode;
  action?: ReactNode;
  loading?: boolean;
  calm?: boolean;
} {
  const returnState = useReturnState();
  // Without a delivery there is nothing to do. The page says so below.
  if (deliveries.data?.length === 0) return { calm: true };
  if (toGrade.isPending) return { loading: true };
  // The To grade panel shows the error.
  if (!toGrade.data) return {};

  const first = toGrade.data.assignments.at(0);
  if (first) {
    return {
      // The list starts with the work that has waited longest.
      sentence: (
        <>
          {plural(toGrade.data.total, 'submission')} {toGrade.data.total === 1 ? 'is' : 'are'}{' '}
          waiting. The oldest is in{' '}
          <strong className="font-semibold">{first.assignmentTitle}</strong>, {first.deliveryLabel},
          from {describeDaysAgo(first.oldestSubmittedAt)}.
        </>
      ),
      action: (
        <ButtonLink
          to={gradingPath(first)}
          state={returnState}
          variant="brand"
          className={actionClass}
        >
          Start grading
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      ),
    };
  }

  // Wait, or "all caught up" would flash before the next thing to do.
  if (deliveries.isPending || attention.isPending) return { loading: true };
  for (const delivery of sortByNextStep(deliveries.data ?? [])) {
    const step = getNextStep(delivery);
    if (!delivery.subscriptionActive || !step?.action) continue;
    return {
      calm: true,
      sentence: `Nothing to grade. ${delivery.label}, ${delivery.courseTitle}: ${step.note}`,
      action: (
        <ButtonLink to={step.action.to} variant="brand" className={actionClass}>
          {step.action.label}
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      ),
    };
  }
  const behind = attention.data?.total ?? 0;
  if (behind > 0) {
    return {
      calm: true,
      sentence: `Nothing to grade. ${plural(behind, 'student')} to check below.`,
    };
  }
  // Only say all is well when every list behind it has loaded.
  const allLoaded = deliveries.data !== undefined && attention.data !== undefined;
  return {
    calm: true,
    sentence: allLoaded
      ? "You're all caught up. Nothing is waiting to be graded."
      : 'Nothing to grade.',
  };
}

export function TeacherDashboardHero(queries: HeroQueries) {
  const name = useSession()?.name.trim() ?? 'Teacher';
  const { sentence, action, loading, calm } = useNextAction(queries);

  return (
    <header className="flex items-center gap-6 rounded-lg bg-teal-200 p-4 text-neutral-900 sm:p-8">
      <div className="min-w-0 flex-1">
        <h1
          id="teacher-dashboard-title"
          tabIndex={-1}
          className="text-xl font-semibold wrap-anywhere"
        >
          {greetingForHour(new Date().getHours())}, {name}
        </h1>
        {/* Keeps its height while loading, so the page does not jump. */}
        {(loading === true || sentence !== undefined) && (
          <div className="mt-2 min-h-12 max-w-xl text-base">
            {loading ? (
              <Skeleton label="Loading your next step" className="h-12 max-w-md bg-white/60" />
            ) : (
              <p className="wrap-anywhere">{sentence}</p>
            )}
          </div>
        )}
        {action}
      </div>
      {calm ? (
        <TeacherDeskArt className="w-56 shrink-0 max-md:hidden" />
      ) : (
        <GradingArt className="w-80 shrink-0 max-lg:hidden" />
      )}
    </header>
  );
}
