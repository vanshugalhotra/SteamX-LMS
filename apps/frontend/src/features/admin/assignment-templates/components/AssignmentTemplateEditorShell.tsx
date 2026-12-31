import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import {
  AssignmentViewSwitch,
  type AssignmentEditorView,
} from '@/features/assignments/components/AssignmentEditorLayout';
import type { AssignmentTemplateStatus } from '@/features/assignments/model/types';

const TIPS = [
  'Use only Single choice questions, or any mix of Text and File upload.',
  'Mark the correct answer of every Single choice question. None is selected by default.',
  'The course and lesson can’t be changed after you save. Duplicate the assignment to use it elsewhere.',
];

const STATUS_TAGS = {
  DRAFT: { label: 'Draft', variant: 'warning' },
  ACTIVE: { label: 'Active', variant: 'success' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' },
} as const;

/** Page frame of Add and Edit: breadcrumb, title and the Build / Student preview switch. */
export function AssignmentTemplateEditorShell({
  title,
  status,
  backTo,
  children,
  activeView,
  onViewChange,
}: {
  title: string;
  /** Leave out for a new assignment. */
  status?: AssignmentTemplateStatus;
  /** The list, with its search, filters and page. */
  backTo: string;
  children: ReactNode;
  activeView: AssignmentEditorView;
  onViewChange: (view: AssignmentEditorView) => void;
}) {
  return (
    <FormPageLayout
      bare
      title={title}
      subtitle="Teachers can copy active assignments into their own deliveries."
      tag={status ? STATUS_TAGS[status].label : 'New'}
      tagVariant={status && STATUS_TAGS[status].variant}
      backTo={backTo}
      backLabel="Assignments"
      tips={TIPS}
      tabs={<AssignmentViewSwitch value={activeView} onChange={onViewChange} />}
    >
      {children}
    </FormPageLayout>
  );
}
