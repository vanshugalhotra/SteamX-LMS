import { useLocation, useNavigate, useParams } from 'react-router';
import { useState } from 'react';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { getReturnPath } from '@/features/auth/model/redirects';
import { isStatus404 } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';
import { useAssignmentTemplate } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function AssignmentTemplateEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState<'build' | 'preview'>('build');
  const { data: template, isPending, error, refetch } = useAssignmentTemplate(id);
  usePageTitle(template ? `Edit ${template.title}` : 'Edit assignment', 'Assignments');
  const backTo = getReturnPath(useLocation().state) ?? PATHS.admin.assignmentTemplates;
  let content;
  if (isPending) {
    content = (
      <div role="status" aria-label="Loading assignment">
        <Skeleton className="h-150" />
      </div>
    );
    // A failed background refetch keeps the loaded form, unless the template is gone.
  } else if (error && (!template || isStatus404(error))) {
    content = (
      <RecordError
        resource="Assignment"
        error={error}
        backTo={backTo}
        backLabel="Back to assignments"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <AssignmentTemplateForm
        key={template.id}
        template={template}
        activeView={activeView}
        onViewChange={setActiveView}
        onCancel={() => void navigate(backTo, { replace: true })}
      />
    );
  }
  return (
    <AssignmentTemplateEditorShell
      title="Edit assignment"
      status={template?.status}
      backTo={backTo}
      activeView={activeView}
      onViewChange={setActiveView}
    >
      {content}
    </AssignmentTemplateEditorShell>
  );
}
