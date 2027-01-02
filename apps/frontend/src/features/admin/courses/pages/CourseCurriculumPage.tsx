import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { ErrorState } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { PATHS } from '@/lib/paths';
import type { CourseOutline, CourseOutlineModule } from '../model/types';
import { CourseBanner } from '../components/CourseBanner';
import { CurriculumModulesSection } from '../components/curriculum/CurriculumModulesSection';
import { useCourseOutline } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

function CourseCurriculumContent({ outline }: { outline: CourseOutline }) {
  const location = useLocation();
  const navigate = useNavigate();
  // Set by CourseCreatePage: a new course starts with its first module.
  const addModule = (location.state as { addModule?: boolean } | null)?.addModule === true;
  const [moduleDialog, setModuleDialog] = useState<CourseOutlineModule | 'new' | null>(
    addModule ? 'new' : null,
  );

  // History state survives a refresh, so clear it or the dialog would open again.
  useEffect(() => {
    if (addModule) void navigate(location.pathname, { replace: true, state: null });
  }, [addModule, location.pathname, navigate]);

  return (
    <>
      <CourseBanner outline={outline} />
      {outline.course.status === 'DRAFT' && (
        <Alert variant="warning" title="This course is a draft">
          Students can’t see anything in it until you publish it.
        </Alert>
      )}
      {outline.course.status === 'ARCHIVED' && (
        <Alert variant="info" title="This course is archived">
          Lessons already released to students stay available until their access ends.
        </Alert>
      )}
      <CurriculumModulesSection
        outline={outline}
        moduleDialog={moduleDialog}
        setModuleDialog={setModuleDialog}
      />
    </>
  );
}

export function CourseCurriculumPage() {
  const { id = '' } = useParams();
  const { data, isPending, error, isError, refetch } = useCourseOutline(id);
  usePageTitle('Curriculum', data?.course.title ?? 'Courses & Lessons');
  const retry = () => {
    void refetch();
  };

  const renderContent = () => {
    if (isPending) {
      return (
        <div className="space-y-6" role="status" aria-label="Loading course curriculum">
          <Skeleton className="h-60" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      );
    }

    if (!data) {
      return (
        <RecordError
          resource="Course"
          error={error}
          backTo={PATHS.admin.courses}
          backLabel="Back to courses"
          onRetry={retry}
        />
      );
    }

    return (
      <>
        {isError && <ErrorState error={error} onRetry={retry} />}
        <CourseCurriculumContent key={id} outline={data} />
      </>
    );
  };

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[
          { label: 'Courses & Lessons', to: PATHS.admin.courses },
          { label: data?.course.title ?? 'Course' },
        ]}
      />
      {renderContent()}
    </div>
  );
}
