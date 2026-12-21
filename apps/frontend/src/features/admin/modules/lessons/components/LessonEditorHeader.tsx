import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { Spinner } from '@/components/ui/spinner';
import { SegmentedControl, type SegmentOption } from '@/components/ui/segmented-control';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Lesson } from '../model/types';
import { LESSON_TITLE_MAX_LENGTH } from '../config/lessons.config';

export type LessonEditorView = 'edit' | 'preview';

const VIEW_OPTIONS: SegmentOption<LessonEditorView>[] = [
  { value: 'edit', label: 'Edit' },
  { value: 'preview', label: 'Preview' },
];

function pluralEdits(count: number) {
  return `${String(count)} ${count === 1 ? 'edit' : 'edits'}`;
}

function SaveStatus({
  pending,
  hasChanges,
  editCount,
}: {
  pending: boolean;
  hasChanges: boolean;
  editCount: number;
}) {
  const label = pending
    ? 'Saving…'
    : hasChanges
      ? editCount > 0
        ? `Unsaved changes · ${pluralEdits(editCount)}`
        : 'Unsaved changes'
      : 'All changes saved';
  const dotClassName = pending
    ? 'bg-yellow-500 animate-pulse'
    : hasChanges
      ? 'bg-yellow-500'
      : 'bg-teal-500';
  return (
    <p
      role="status"
      className={cn(
        'inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold',
        hasChanges || pending
          ? 'bg-brand-draft text-brand-draft-ink'
          : 'bg-brand-side text-gray-600',
      )}
    >
      <span className={cn('size-2 rounded-full', dotClassName)} aria-hidden="true" />
      {label}
    </p>
  );
}

export function LessonEditorHeader({
  lesson,
  title,
  titleIssue,
  version,
  hasChanges,
  editCount,
  pending,
  view,
  onViewChange,
  onTitleChange,
  onDiscard,
  onSave,
}: {
  lesson: Lesson;
  title: string;
  titleIssue: string;
  version: number;
  hasChanges: boolean;
  editCount: number;
  pending: boolean;
  view: LessonEditorView;
  onViewChange: (view: LessonEditorView) => void;
  onTitleChange: (title: string) => void;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return (
    <header className="sticky top-0 z-10 flex flex-col gap-3 border-b border-brand-line bg-white pb-4 pt-2 xl:flex-row xl:items-start xl:justify-between">
      <div className="min-w-0 flex-1 xl:min-w-70">
        {view === 'edit' ? (
          <>
            <label htmlFor="lesson-title" className="sr-only">
              Lesson title
            </label>
            <Input
              id="lesson-title"
              className="h-auto truncate rounded-lg border-transparent bg-transparent px-0 py-0.5 text-2xl font-bold leading-tight text-brand-navy hover:border-transparent focus-visible:px-2 sm:text-3xl"
              maxLength={LESSON_TITLE_MAX_LENGTH}
              readOnly={pending}
              value={title}
              aria-invalid={titleIssue ? true : undefined}
              aria-describedby={titleIssue ? 'lesson-title-error' : undefined}
              onChange={(e) => {
                onTitleChange(e.target.value);
              }}
            />
            {titleIssue && (
              <p id="lesson-title-error" role="alert" className="mt-1 text-xs text-danger">
                {titleIssue}
              </p>
            )}
          </>
        ) : (
          <h1 className="text-2xl font-bold leading-tight text-brand-navy sm:text-3xl">{title}</h1>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
          <CourseStatusBadge status={lesson.status} />
          <span>
            Version {String(version)}
            {lesson.audience === 'TEACHER_ONLY' && ' · Teachers only'}
            {hasChanges &&
              editCount > 0 &&
              ` · ${String(editCount)} unsaved ${editCount === 1 ? 'edit' : 'edits'}`}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 xl:flex-nowrap xl:justify-end">
        <SegmentedControl
          label="View"
          hideLabel
          compact
          inline
          options={VIEW_OPTIONS}
          value={view}
          onChange={onViewChange}
        />
        <SaveStatus pending={pending} hasChanges={hasChanges} editCount={editCount} />
        <Button
          type="button"
          variant="outline"
          className="h-11 font-semibold"
          disabled={!hasChanges || pending}
          onClick={onDiscard}
        >
          Discard changes
        </Button>
        <Button
          type="button"
          className="h-11 min-w-36 font-semibold"
          disabled={!hasChanges || pending}
          onClick={onSave}
        >
          {pending ? (
            <Spinner className="size-4" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          {pending ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </header>
  );
}
