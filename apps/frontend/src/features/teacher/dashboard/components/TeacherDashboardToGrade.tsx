import { Link } from 'react-router';
import { ButtonLink } from '@/components/ui/button-link';
import { describeDaysAgo } from '@/lib/date-helper';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import type { TeacherToGradeAssignment, TeacherToGradeResponse } from '../model/types';
import {
  DashboardEmptyState,
  DashboardPanel,
  DashboardPanelFooter,
  dashboardRowClass,
  DashboardRowText,
  dashboardTextLinkClass,
} from './DashboardPanel';

/** The grading page opens the first student with this filter. */
function gradingPath({ deliveryId, assignmentId }: TeacherToGradeAssignment) {
  return withParams(PATHS.teacher.deliveryAssignmentSubmissions(deliveryId, assignmentId), {
    state: 'SUBMITTED',
  });
}

export function TeacherDashboardToGrade({ data }: { data: TeacherToGradeResponse }) {
  const returnState = useReturnState();
  const first = data.assignments.at(0);

  return (
    <DashboardPanel
      title="To grade"
      titleId="teacher-dashboard-to-grade-title"
      note={first && plural(data.total, 'submission')}
    >
      {first ? (
        <>
          <ul className="divide-y divide-gray-200">
            {data.assignments.map((item) => (
              <li key={item.assignmentId}>
                <Link to={gradingPath(item)} state={returnState} className={dashboardRowClass}>
                  <DashboardRowText
                    title={item.assignmentTitle}
                    detail={`${item.deliveryLabel} · ${item.courseTitle}`}
                  />{' '}
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-brand-navy">
                      {item.waitingCount.toLocaleString()} to grade
                    </span>{' '}
                    <span className="block text-xs text-gray-600">
                      oldest {describeDaysAgo(item.oldestSubmittedAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <DashboardPanelFooter>
            <ButtonLink to={gradingPath(first)} state={returnState} variant="brand" size="sm">
              Start grading
            </ButtonLink>
            <Link
              to={withParams(PATHS.teacher.assignments, { view: 'TO_GRADE' })}
              className={dashboardTextLinkClass}
            >
              All work to grade
            </Link>
          </DashboardPanelFooter>
        </>
      ) : (
        <DashboardEmptyState
          title="Nothing to grade"
          description="Work your students submit appears here."
        />
      )}
    </DashboardPanel>
  );
}
