/** The report of one school for a period, ready to print. */
import { useParams } from 'react-router';
import { FilterBar } from '@/components/list/FilterBar';
import { PeriodFilter } from '@/components/list/PeriodFilter';
import { PrintButton } from '@/components/PrintButton';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { periodDays, PERIODS, type Period } from '@/lib/period';
import { usePageTitle } from '@/lib/use-page-title';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { SchoolReport } from '../components/SchoolReport';
import { SchoolReportBanner } from '../components/SchoolReportBanner';
import { SchoolReportView } from '../components/SchoolReportView';
import { describePeriod } from '../model/school-report';
import { useSchool, useSchoolReport } from '../queries';

export function SchoolReportPage() {
  const { id = '' } = useParams();
  const list = useUrlListParams();
  const [periodName] = list.option('period', PERIODS);
  const [customFrom, setCustomFrom] = list.day('from');
  const [customTo, setCustomTo] = list.day('to');
  const period =
    periodName === 'CUSTOM' ? { from: customFrom, to: customTo } : periodDays(periodName);
  const { from, to } = period;
  const hasPeriod = from !== '' || to !== '';
  const isReversed = from !== '' && to !== '' && from > to;
  const reportQuery = useSchoolReport(id, period, !isReversed);
  const report = reportQuery.data;
  const error = getLoadError(reportQuery);
  // Loaded by itself, so the banner stays while another period loads.
  const school = useSchool(id).data ?? report?.school;
  usePageTitle('Report', school?.name ?? 'School');

  const changePeriod = (next: Period) => {
    // Custom dates start from the days already on screen.
    const days = next === 'CUSTOM' ? period : { from: '', to: '' };
    list.update({ period: next === 'ANY' ? '' : next, ...days });
  };

  let content;
  if (isReversed) {
    content = <Alert title="Check the dates">The To date must be on or after the From date.</Alert>;
  } else if (error) {
    content = (
      <RecordError
        resource="School"
        error={error}
        backTo={PATHS.admin.schools}
        backLabel="Back to schools"
        onRetry={() => void reportQuery.refetch()}
      />
    );
  } else if (!report) {
    content = (
      <div role="status" aria-label="Loading report" className="space-y-5">
        <Skeleton className="h-18" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  } else {
    content = <SchoolReportView report={report} hasPeriod={hasPeriod} />;
  }

  return (
    <div className="max-w-7xl space-y-5">
      <Breadcrumb
        items={[
          { label: 'Schools', to: PATHS.admin.schools },
          { label: school?.name ?? 'School', to: PATHS.admin.schoolView(id) },
          { label: 'Report' },
        ]}
      />
      {school ? (
        <SchoolReportBanner
          school={school}
          action={
            report &&
            !isReversed &&
            !error && (
              <PrintButton
                fileName={`School report - ${report.school.name} - ${describePeriod(period)}`}
              >
                <SchoolReport report={report} period={period} />
              </PrintButton>
            )
          }
        />
      ) : (
        !error && <Skeleton className="h-44" />
      )}
      {(school ?? !error) && (
        <FilterBar>
          <PeriodFilter
            period={periodName}
            from={customFrom}
            to={customTo}
            onPeriodChange={changePeriod}
            onFromChange={setCustomFrom}
            onToChange={setCustomTo}
          />
          {hasPeriod && !isReversed && (
            <p className="text-sm text-neutral-600">{describePeriod(period)}</p>
          )}
        </FilterBar>
      )}
      {content}
    </div>
  );
}
