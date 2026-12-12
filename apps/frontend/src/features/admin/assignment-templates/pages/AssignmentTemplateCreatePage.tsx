import { useNavigate } from 'react-router';
import { useState } from 'react';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';

export function AssignmentTemplateCreatePage() {
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState<'build' | 'preview'>('build');
  return (
    <AssignmentTemplateEditorShell
      title="Create template"
      activeView={activeView}
      onViewChange={setActiveView}
    >
      <AssignmentTemplateForm
        activeView={activeView}
        onDone={(id) =>
          void navigate(
            id ? PATHS.admin.assignmentTemplateEdit(id) : PATHS.admin.assignmentTemplates,
          )
        }
        onCancel={() => void navigate(PATHS.admin.assignmentTemplates)}
      />
    </AssignmentTemplateEditorShell>
  );
}
