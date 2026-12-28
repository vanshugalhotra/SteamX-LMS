import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';
import { useAssignmentTemplate } from '../queries';

/** `?copyFrom=<id>` fills the form in from an existing template. Nothing is saved until the admin saves. */
export function AssignmentTemplateCreatePage() {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: unknown };
  const from = getReturnPath(state) ?? PATHS.admin.assignmentTemplates;
  const [searchParams] = useSearchParams();
  const copyFromId = searchParams.get('copyFrom') ?? '';
  const copyFrom = useAssignmentTemplate(copyFromId);
  const [activeView, setActiveView] = useState<'build' | 'preview'>('build');

  let content;
  if (copyFromId && copyFrom.isPending) {
    content = (
      <div role="status" aria-label="Loading assignment template">
        <Skeleton className="h-48" />
      </div>
    );
    // A failed background refetch keeps the form that was filled in from the loaded copy.
  } else if (copyFromId && copyFrom.isError && !copyFrom.data) {
    content = (
      <RecordError
        resource="Assignment template"
        error={copyFrom.error}
        backTo={from}
        backLabel="Back to templates"
        onRetry={() => void copyFrom.refetch()}
      />
    );
  } else {
    content = (
      <AssignmentTemplateForm
        copyFrom={copyFrom.data}
        activeView={activeView}
        onViewChange={setActiveView}
        onDone={(id) =>
          void navigate(PATHS.admin.assignmentTemplateEdit(id), {
            replace: true,
            state: { from, discardChanges: true },
          })
        }
        onCancel={() => void navigate(from, { replace: true })}
      />
    );
  }
  return (
    <AssignmentTemplateEditorShell
      title="Create template"
      backTo={from}
      activeView={activeView}
      onViewChange={setActiveView}
    >
      {content}
    </AssignmentTemplateEditorShell>
  );
}
