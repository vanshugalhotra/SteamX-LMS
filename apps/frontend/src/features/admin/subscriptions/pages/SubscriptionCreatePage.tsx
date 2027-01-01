import { useLocation, useNavigate } from 'react-router';
import { usePresetCourse } from '@/features/admin/courses/use-preset-course';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { SubscriptionForm } from '../components/SubscriptionForm';
import { SubscriptionFormLayout } from '../components/SubscriptionFormLayout';
import { useShowSavedTerm } from '../use-show-saved-term';
import { usePageTitle } from '@/lib/use-page-title';

export function SubscriptionCreatePage() {
  usePageTitle('Add subscription', 'Subscriptions');
  const navigate = useNavigate();
  const backTo = getReturnPath(useLocation().state) ?? PATHS.admin.subscriptions;
  const showSavedTerm = useShowSavedTerm();
  const presetSchool = usePresetSchool();
  const presetCourse = usePresetCourse();

  return (
    <SubscriptionFormLayout
      title="New subscription"
      subtitle="Give one school access to one course between two dates."
      backTo={backTo}
    >
      {presetSchool.isLoading || presetCourse.isLoading ? (
        <div
          className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
          role="status"
          aria-label="Loading form"
        />
      ) : (
        <SubscriptionForm
          presetSchool={presetSchool.school}
          presetCourseId={presetCourse.course?.id}
          mode="create"
          onDone={(saved) => {
            showSavedTerm(saved, 'Subscription created');
          }}
          onCancel={() => {
            void navigate(backTo, { replace: true });
          }}
        />
      )}
    </SubscriptionFormLayout>
  );
}
