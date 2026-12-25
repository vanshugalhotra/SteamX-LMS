import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { SubscriptionForm } from '../components/SubscriptionForm';
import { SubscriptionFormLayout } from '../components/SubscriptionFormLayout';

export function SubscriptionCreatePage() {
  const navigate = useNavigate();
  const preset = usePresetSchool();
  const backToDirectory = () => {
    void navigate(PATHS.admin.subscriptions);
  };

  return (
    <SubscriptionFormLayout
      title="New subscription"
      subtitle="Grant a school access to a published course for a defined term."
    >
      {preset.isLoading ? (
        <div
          className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
          role="status"
          aria-label="Loading school"
        />
      ) : (
        <SubscriptionForm
          presetSchool={preset.school}
          mode="create"
          onDone={backToDirectory}
          onCancel={backToDirectory}
        />
      )}
    </SubscriptionFormLayout>
  );
}
