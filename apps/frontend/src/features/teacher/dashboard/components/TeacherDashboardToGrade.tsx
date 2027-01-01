import { Link } from 'react-router';
import { describeDaysAgo } from '@/lib/date-helper';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { gradingPath } from '../model/grading-path';
import type { TeacherToGradeResponse } from '../model/types';
import { useDeliveryThumbnails } from '../use-delivery-thumbnails';
import { CoursePicture } from './CoursePicture';
import {
  DashboardEmptyState,
  DashboardPanel,
  DashboardPanelFooter,
  dashboardRowClass,
  dashboardTextLinkClass,
} from './DashboardPanel';
import { RowArrow } from './RowArrow';

export function TeacherDashboardToGrade({ data }: { data: TeacherToGradeResponse }) {
  const returnState = useReturnState();
  const thumbnails = useDeliveryThumbnails();
  const hasWork = data.assignments.length > 0;

  return (
    <DashboardPanel
      title="To grade"
      titleId="teacher-dashboard-to-grade-title"
      note={hasWork ? plural(data.total, 'submission') : undefined}
    >
      {hasWork ? (
        <>
          <ul className="divide-y divide-border">
            {data.assignments.map((item) => (
              <li key={item.assignmentId}>
                <Link to={gradingPath(item)} state={returnState} className={dashboardRowClass}>
                  <CoursePicture thumbnail={thumbnails.get(item.deliveryId)} />
                  {/* On a phone the count sits under the title, so the title has room. */}
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-anywhere font-semibold text-neutral-900">
                        {item.assignmentTitle}
                      </span>{' '}
                      <span className="block wrap-anywhere text-xs text-neutral-600">
                        {item.deliveryLabel} · {item.courseTitle}
                      </span>{' '}
                      <span className="block text-xs text-neutral-600">
                        Oldest {describeDaysAgo(item.oldestSubmittedAt)}
                      </span>
                    </span>{' '}
                    <span className="rounded-full bg-coral-100 px-3 py-1 text-xs font-semibold whitespace-nowrap text-neutral-900">
                      {item.waitingCount.toLocaleString()} to grade
                    </span>
                  </span>
                  <RowArrow />
                </Link>
              </li>
            ))}
          </ul>
          <DashboardPanelFooter>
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
