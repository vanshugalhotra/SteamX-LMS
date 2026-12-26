import { useNavigate, useParams } from 'react-router';
import { useState } from 'react';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';
import { useAssignmentTemplate } from '../queries';

export function AssignmentTemplateEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState<'build' | 'preview'>('build');
  const template = useAssignmentTemplate(id);
  const back = () => void navigate(PATHS.admin.assignmentTemplates, { replace: true });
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
    content = (
      <RecordError
        resource="Assignment template"
        error={template.error}
        backTo={PATHS.admin.assignmentTemplates}
        backLabel="Back to templates"
        onRetry={() => void template.refetch()}
      />
    );
  } else {
    content = (
      <AssignmentTemplateForm
        key={template.data.id}
        template={template.data}
        activeView={activeView}
        onCancel={back}
      />
    );
  }
  return (
    <AssignmentTemplateEditorShell
      title="Edit template"
      activeView={activeView}
      onViewChange={setActiveView}
    >
      {content}
    </AssignmentTemplateEditorShell>
  );
}
