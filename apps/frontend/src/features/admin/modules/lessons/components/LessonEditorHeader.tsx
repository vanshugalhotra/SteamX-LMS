// Sticky editor header: breadcrumb, title, version line, Edit/Preview switch and save controls.
import type { Ref } from 'react';
import { Link } from 'react-router';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { cn } from '@/lib/utils';
import { PATHS } from '@/lib/paths';
import type { Lesson } from '../model/types';
import { LESSON_TITLE_MAX_LENGTH } from '../config/lessons.config';
import { Segmented } from './editor-ui';

export type LessonEditorView = 'edit' | 'preview';

/** What the header reports, in priority order. */
export type SaveState = 'saving' | 'conflict' | 'invalid' | 'unsaved' | 'empty' | 'saved';

const VIEW_OPTIONS = [
  { value: 'edit', label: 'Edit' },
  { value: 'preview', label: 'Preview' },
] as const;

const plural = (count: number, word: string) =>
  `${String(count)} ${word}${count === 1 ? '' : 's'}`;

export interface LessonBreadcrumb {
  courseTitle?: string;
  moduleTitle?: string;
  modulePosition?: number;
}

function Breadcrumb({ lesson, crumbs }: { lesson: Lesson; crumbs: LessonBreadcrumb }) {
  const module = crumbs.moduleTitle
    ? `Module ${String(crumbs.modulePosition ?? '')} · ${crumbs.moduleTitle}`
    : 'Module';
  return (
    <nav aria-label="Breadcrumb">
      <p className="le-crumbs">
        <Link to={PATHS.admin.courses}>Courses &amp; Lessons</Link>
        {' / '}
        <Link to={PATHS.admin.courseCurriculum(lesson.courseId)}>
          {crumbs.courseTitle ?? 'Course'}
        </Link>
        {` / ${module} / `}
        <b>Lesson {String(lesson.position)}</b>
      </p>
    </nav>
  );
}

function versionLine(state: SaveState, version: number, editCount: number, justSaved: boolean) {
  const base = `Version ${String(version)}`;
  switch (state) {
    case 'saving':
      return editCount > 0 ? `Version ${String(version)} → ${String(version + 1)}` : base;
    case 'conflict':
      return `${base} · a newer version was saved by someone else`;
    case 'invalid':
    case 'unsaved':
      return editCount > 0 ? `${base} · ${plural(editCount, 'unsaved edit')}` : base;
    case 'empty':
      return version === 0 ? `${base} · new lesson` : base;
    case 'saved':
      return justSaved ? `${base} · saved just now` : base;
  }
}

function StatusPill({
  state,
  editCount,
  issueCount,
}: {
  state: SaveState;
  editCount: number;
  issueCount: number;
}) {
  const [tone, label] = {
    saving: ['lx-pill-wn', 'Saving…'],
    conflict: ['lx-pill-wn', 'Newer version saved'],
    invalid: ['lx-pill-er', `${plural(issueCount, 'issue')} to fix`],
    unsaved: [
      'lx-pill-wn',
      editCount > 0 ? `Unsaved changes · ${plural(editCount, 'edit')}` : 'Unsaved changes',
    ],
    empty: ['', 'Nothing to save yet'],
    saved: ['lx-pill-ok', 'All changes saved'],
  }[state];
  return (
    <span role="status" className={cn('lx-pill', tone)}>
      <i className={state === 'saving' ? 'lx-pill-spin' : undefined} aria-hidden="true" />
      {label}
    </span>
  );
}

export function LessonEditorHeader({
  ref,
  lesson,
  crumbs,
  title,
  titleIssue,
  version,
  state,
  editCount,
  issueCount,
  justSaved,
  view,
  onViewChange,
  onTitleChange,
  onDiscard,
  onSave,
  onReload,
}: {
  ref?: Ref<HTMLElement>;
  lesson: Lesson;
  crumbs: LessonBreadcrumb;
  title: string;
  titleIssue: string;
  version: number;
  state: SaveState;
  editCount: number;
  issueCount: number;
  justSaved: boolean;
  view: LessonEditorView;
  onViewChange: (view: LessonEditorView) => void;
  onTitleChange: (title: string) => void;
  onDiscard: () => void;
  onSave: () => void;
  onReload: () => void;
}) {
  const editable = state === 'invalid' || state === 'unsaved';
  return (
    <header ref={ref} className="le-head">
      <div className="min-w-[300px] flex-1">
        <Breadcrumb lesson={lesson} crumbs={crumbs} />
        {view === 'edit' ? (
          <>
            <input
              className="le-title"
              aria-label="Lesson title"
              maxLength={LESSON_TITLE_MAX_LENGTH}
              readOnly={state === 'saving'}
              value={title}
              aria-invalid={titleIssue ? true : undefined}
              aria-describedby={titleIssue ? 'lesson-title-error' : undefined}
              onChange={(event) => {
                onTitleChange(event.target.value);
              }}
            />
            {titleIssue && (
              <p id="lesson-title-error" role="alert" className="le-err">
                <LessonIcon name="warning" />
                {titleIssue}
              </p>
            )}
          </>
        ) : (
          <h1 className="le-title">{title}</h1>
        )}
        <p className="le-mt mt-0.5">
          {versionLine(state, version, editCount, justSaved)}
          {lesson.audience === 'TEACHER_ONLY' && ' · Teachers only'}
        </p>
      </div>
      <div className="le-actions">
        <Segmented label="View" options={VIEW_OPTIONS} value={view} onChange={onViewChange} />
        <StatusPill state={state} editCount={editCount} issueCount={issueCount} />
        {editable && (
          <>
            <button type="button" className="lx-btn lx-btn-gh" onClick={onDiscard}>
              Discard changes
            </button>
            <button type="button" className="lx-btn lx-btn-pr" onClick={onSave}>
              <LessonIcon name="check" />
              Save changes
            </button>
          </>
        )}
        {state === 'conflict' && (
          <button type="button" className="lx-btn lx-btn-pr" onClick={onReload}>
            <LessonIcon name="reload" />
            Reload
          </button>
        )}
        {state === 'saving' && (
          <button type="button" className="lx-btn lx-btn-pr" disabled>
            <i className="lx-spin" aria-hidden="true" />
            Saving…
          </button>
        )}
        {state === 'empty' && (
          <button type="button" className="lx-btn lx-btn-pr" disabled>
            Save changes
          </button>
        )}
        {state === 'saved' && (
          <button type="button" className="lx-btn lx-btn-pr" disabled>
            <LessonIcon name="check" />
            Saved
          </button>
        )}
      </div>
    </header>
  );
}
