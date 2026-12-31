/** Built from the parts of the real student page, so the preview can't drift away from it. */
import { useState, type KeyboardEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AssignmentHeader } from '@/features/student/components/submission/AssignmentHeader';
import { AssignmentInstructions } from '@/features/student/components/submission/AssignmentInstructions';
import { ChoiceQuestion } from '@/features/student/components/submission/ChoiceQuestion';
import { FileQuestion } from '@/features/student/components/submission/FileQuestion';
import { questionListClass } from '@/features/student/components/submission/QuestionCard';
import { TextQuestion } from '@/features/student/components/submission/TextQuestion';
import { sectionTitleClass } from '@/features/student/components/student-styles';
import type { StudentAssignmentItem } from '@/features/student/model/types';
import { formatDateTime } from '@/lib/date-helper';
import type { ClientBlueprintItem } from '../model/blueprint';
import type { AssignmentRubricCategory } from '../model/types';

interface Props {
  title: string;
  description: string;
  items: ClientBlueprintItem[];
  rubric: AssignmentRubricCategory[] | null;
  courseName?: string;
  /** Leave out where teachers choose the date later. */
  dueAt?: string;
  allowResubmission: boolean;
}

/** What the API would send to a student: no correct answers. */
function toStudentItem(item: ClientBlueprintItem, index: number): StudentAssignmentItem {
  return {
    id: item.clientId,
    position: index + 1,
    type: item.type,
    prompt: item.prompt.trim() || 'Question not written yet',
    config:
      item.type === 'FILE_UPLOAD'
        ? // An emptied number field holds NaN.
          {
            ...item.config,
            maxFiles: item.config.maxFiles || 0,
            maxSizeMb: item.config.maxSizeMb || 0,
          }
        : item.type === 'TEXT'
          ? item.config
          : null,
    options:
      item.type === 'SINGLE_CHOICE'
        ? item.options.map(({ text }, optionIndex) => ({
            id: `${item.clientId}-${String(optionIndex)}`,
            position: optionIndex + 1,
            text: text.trim() || `Option ${String(optionIndex + 1)}`,
          }))
        : [],
  };
}

/** The preview sits inside the editor's form, which Enter in an answer would save. */
function keepEnterInPreview(event: KeyboardEvent<HTMLElement>) {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
}

export function AssignmentStudentPreview({
  title,
  description,
  items,
  rubric,
  courseName,
  dueAt,
  allowResubmission,
}: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [triedFileId, setTriedFileId] = useState<string | null>(null);
  let due = 'The teacher sets the due date';
  if (dueAt) due = formatDateTime(dueAt);
  else if (dueAt === '') due = 'No due date';

  const renderQuestion = (item: StudentAssignmentItem) => {
    const shared = { item, disabled: false };
    const answer = {
      value: answers[item.id] ?? '',
      error: undefined,
      onChange: (value: string) => {
        setAnswers((current) => ({ ...current, [item.id]: value }));
      },
    };
    if (item.type === 'TEXT') return <TextQuestion key={item.id} {...shared} {...answer} />;
    if (item.type === 'SINGLE_CHOICE') {
      return <ChoiceQuestion key={item.id} {...shared} {...answer} isCorrect={null} />;
    }
    return (
      <FileQuestion
        key={item.id}
        {...shared}
        files={[]}
        isResubmission={false}
        error={triedFileId === item.id ? "Files can't be added in the preview." : undefined}
        onAdd={() => {
          setTriedFileId(item.id);
        }}
        onRemove={() => undefined}
      />
    );
  };

  return (
    <article
      aria-label="Student preview"
      className="min-w-0 space-y-6"
      onKeyDown={keepEnterInPreview}
    >
      <Alert variant="info">
        This is the student&apos;s page. Try the questions if you like: nothing is saved or sent.
      </Alert>
      <AssignmentHeader
        heading="h2"
        title={title.trim() || 'Untitled assignment'}
        context={courseName?.trim() ? courseName : 'No course selected'}
        status={{ label: 'To do', variant: 'warning' }}
        dueAt={dueAt === '' ? null : (dueAt ?? null)}
        dueText={due}
        questionCount={items.length}
        allowResubmission={allowResubmission}
      />
      <AssignmentInstructions
        description={description}
        rubric={
          rubric?.map((category, index) => ({
            ...category,
            name: category.name.trim() || `Category ${String(index + 1)}`,
          })) ?? null
        }
      />
      <section
        aria-labelledby="preview-questions-title"
        className="rounded-lg border border-border bg-white"
      >
        <h2
          id="preview-questions-title"
          className={`${sectionTitleClass} border-b border-border px-4 py-3 sm:px-6`}
        >
          Questions
        </h2>
        {items.length > 0 ? (
          <ol className={questionListClass}>{items.map(toStudentItem).map(renderQuestion)}</ol>
        ) : (
          <p className="p-4 text-sm text-neutral-600 sm:px-6">
            Questions you add will appear here.
          </p>
        )}
        <div className="flex border-t border-border p-4 sm:justify-end sm:px-6">
          <Button type="button" disabled className="max-sm:w-full">
            Submit assignment
          </Button>
        </div>
      </section>
    </article>
  );
}
