import { ReadyChecklist } from '@/features/assignments/components/ReadyChecklist';
import type { AssignmentDetailsValues } from '../model/details-form';

/** What a draft still needs before the teacher can publish it. */
export function PublishChecklist({
  details,
  questionCount,
  missing,
  note,
}: {
  details: AssignmentDetailsValues;
  questionCount: number;
  /** What the questions still miss, from `validateBlueprint`. */
  missing: string[];
  note: string;
}) {
  return (
    <ReadyChecklist
      title="Before you publish"
      readyTitle="Ready to publish"
      steps={[
        { label: 'Enter a title', done: details.title.trim() !== '' },
        { label: 'Set a due date', done: details.dueAt !== '' },
        { label: 'Add at least one question', done: questionCount > 0 },
        { label: 'Complete every question', done: missing.length === 0 },
      ]}
      note={note}
    />
  );
}
