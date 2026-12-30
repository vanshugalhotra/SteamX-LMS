import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { BackLink } from '@/components/ui/back-link';
import { ErrorState } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import type { CourseOutline, CourseOutlineModule } from '../model/types';
import { CourseSummaryHeader } from '../components/CourseSummaryHeader';
import { CurriculumModulesSection } from '../components/CurriculumModulesSection';
import { useCourseOutline } from '../queries';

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
      <CourseSummaryHeader
        outline={outline}
        onAddModule={() => {
          setModuleDialog('new');
        }}
      />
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
  const retry = () => {
    void refetch();
  };

  const renderContent = () => {
    if (isPending) {
      return (
        <div className="space-y-5" role="status" aria-label="Loading course curriculum">
          <div className="h-52 animate-pulse rounded-3xl bg-gray-100" />
          <div className="h-16 animate-pulse rounded-3xl bg-gray-100" />
          <div className="h-16 animate-pulse rounded-3xl bg-gray-100" />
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
    <div className="space-y-6">
      <BackLink to={PATHS.admin.courses}>All courses</BackLink>
      {renderContent()}
    </div>
  );
}
