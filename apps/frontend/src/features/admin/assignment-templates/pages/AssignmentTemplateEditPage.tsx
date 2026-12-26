import { useLocation, useNavigate, useParams } from 'react-router';
import { useState } from 'react';
import { RecordError } from '@/components/ui/record-error';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';
import { useAssignmentTemplate } from '../queries';

export function AssignmentTemplateEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState<'build' | 'preview'>('build');
  const template = useAssignmentTemplate(id);
  const backTo = getReturnPath(useLocation().state) ?? PATHS.admin.assignmentTemplates;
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
        backTo={backTo}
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
        onViewChange={setActiveView}
        onCancel={() => void navigate(backTo, { replace: true })}
      />
    );
  }
  return (
    <AssignmentTemplateEditorShell
      title={template.data?.title ?? 'Edit template'}
      status={template.data?.status}
      backTo={backTo}
      activeView={activeView}
      onViewChange={setActiveView}
    >
      {content}
    </AssignmentTemplateEditorShell>
  );
}
