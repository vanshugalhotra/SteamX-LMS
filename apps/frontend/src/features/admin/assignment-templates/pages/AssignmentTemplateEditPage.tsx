import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';
import { useAssignmentTemplate } from '../queries';

export function AssignmentTemplateEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const template = useAssignmentTemplate(id);
  const back = () => void navigate(PATHS.admin.assignmentTemplates);
  let content;
  if (template.isPending) {
    content = (
      <div
        role="status"
        aria-label="Loading assignment template"
        className="h-48 animate-pulse rounded-xl bg-gray-100"
      />
    );
  } else if (template.error) {
    const notFound = template.error instanceof ApiError && template.error.status === 404;
    content = (
      <div className="space-y-3">
        <Alert>
          {notFound ? 'Assignment template not found.' : getErrorMessage(template.error)}
        </Alert>
        {!notFound && (
          <Button variant="secondary" onClick={() => void template.refetch()}>
            Retry
          </Button>
        )}
      </div>
    );
  } else {
    content = <AssignmentTemplateForm template={template.data} onDone={back} onCancel={back} />;
  }
  return (
    <AssignmentTemplateEditorShell title="Edit template">{content}</AssignmentTemplateEditorShell>
  );
}
