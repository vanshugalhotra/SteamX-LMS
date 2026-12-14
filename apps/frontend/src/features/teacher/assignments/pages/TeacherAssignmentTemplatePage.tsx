import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { PATHS } from '@/lib/paths';

export function TeacherAssignmentTemplatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const backTo = id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries;

  return (
    <FormPageLayout
      title="Use assignment template"
      subtitle="Create a delivery assignment from an active template"
      backTo={backTo}
      backLabel="Assignments"
      className="max-w-4xl"
    >
      <div className="space-y-4">
        <Alert>
          Active template selection is not available yet because the backend needs a teacher-safe,
          delivery-scoped template-list endpoint.
        </Alert>
        <p className="text-sm text-gray-600">
          The existing template-copy contract is preserved. No static templates or unsupported
          template data are shown.
        </p>
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={() => void navigate(backTo)}>
            Back to assignments
          </Button>
        </div>
      </div>
    </FormPageLayout>
  );
}
