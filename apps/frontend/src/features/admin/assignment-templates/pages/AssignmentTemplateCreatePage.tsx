import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { AssignmentTemplateForm } from '../components/AssignmentTemplateForm';
import { AssignmentTemplateEditorShell } from '../components/AssignmentTemplateEditorShell';

export function AssignmentTemplateCreatePage() {
  const navigate = useNavigate();
  return (
    <AssignmentTemplateEditorShell title="Create template">
      <AssignmentTemplateForm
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
