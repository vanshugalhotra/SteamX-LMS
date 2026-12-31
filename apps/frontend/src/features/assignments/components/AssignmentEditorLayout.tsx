/** Page parts shared by the admin and teacher assignment forms. */
import type { ReactNode } from 'react';
import { Eye, PencilLine } from 'lucide-react';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { SegmentedControl } from '@/components/ui/segmented-control';

export type AssignmentEditorView = 'build' | 'preview';

const VIEW_OPTIONS = [
  { value: 'build', label: 'Build', icon: PencilLine },
  { value: 'preview', label: 'Student preview', icon: Eye },
] as const;

export function AssignmentViewSwitch({
  value,
  onChange,
}: {
  value: AssignmentEditorView;
  onChange: (view: AssignmentEditorView) => void;
}) {
  return (
    <SegmentedControl
      label="View"
      hideLabel
      inline
      options={[...VIEW_OPTIONS]}
      value={value}
      onChange={onChange}
    />
  );
}

/** The form or its questions, with an overview that stays in sight beside it on wide screens. */
export function AssignmentEditorColumns({
  aside,
  children,
}: {
  aside: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-6">{children}</div>
      <aside
        aria-label="Assignment overview"
        className="min-w-0 space-y-4 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto"
      >
        {aside}
      </aside>
    </div>
  );
}

/** Form buttons that stay in sight at the bottom of a long form. */
export function AssignmentSaveBar({
  error,
  children,
}: {
  error: ActionFailure | null;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 space-y-3 rounded-t-lg border border-border bg-white p-3 sm:px-4">
      {error && <ActionError failure={error} />}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-neutral-600 max-sm:hidden">
          <span aria-hidden="true" className="text-danger">
            *
          </span>{' '}
          Required field
        </p>
        <div className="ml-auto flex flex-wrap gap-3 max-sm:w-full max-sm:*:flex-1">{children}</div>
      </div>
    </div>
  );
}
