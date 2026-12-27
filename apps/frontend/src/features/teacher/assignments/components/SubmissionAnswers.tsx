import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { ITEM_TYPE_LABELS } from '@/features/assignments/model/labels';
import { fetchTeacherSubmissionFileDownload } from '../api/api';
import type {
  DeliveryAssignmentItem,
  TeacherSubmissionAnswer,
  TeacherSubmissionDetail,
  TeacherSubmissionFile,
  TeacherSubmissionItem,
} from '../model/types';
import { formatSubmissionFileSize } from '../submission-file-size';

function ChoiceAnswer({
  item,
  answer,
  correctOptionId,
}: {
  item: TeacherSubmissionItem;
  answer: TeacherSubmissionAnswer | undefined;
  /** Undefined until the assignment is loaded; then the answer is shown without a mark. */
  correctOptionId: string | undefined;
}) {
  const textOf = (id: string | null | undefined) =>
    item.options.find((option) => option.id === id)?.text;
  const isCorrect = answer?.selectedOptionId === correctOptionId;

  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="flex flex-wrap items-center gap-2 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2">
        <span className="font-medium">
          {textOf(answer?.selectedOptionId) ?? 'No answer selected.'}
        </span>
        {correctOptionId && (
          <Badge variant={isCorrect ? 'success' : 'danger'}>{isCorrect ? 'Right' : 'Wrong'}</Badge>
        )}
      </p>
      {correctOptionId && !isCorrect && (
        <p className="text-gray-600">Correct answer: {textOf(correctOptionId)}</p>
      )}
    </div>
  );
}

function SubmittedFiles({
  files,
  onOpen,
}: {
  files: TeacherSubmissionFile[];
  onOpen: (fileId: string) => void;
}) {
  if (files.length === 0) {
    return <p className="mt-3 text-sm text-gray-600">No files were submitted.</p>;
  }
  return (
    <ul className="mt-3 space-y-2">
      {files.map((file) => (
        <li
          key={file.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-100 bg-teal-50 p-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium wrap-break-word">{file.filename}</p>
            <p className="text-xs text-gray-600">{formatSubmissionFileSize(file.sizeBytes)}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Open ${file.filename}`}
            onClick={() => {
              onOpen(file.id);
            }}
          >
            Open
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function SubmissionAnswers({
  deliveryId,
  detail: { assignment, submission },
  assignmentItems,
}: {
  deliveryId: string;
  detail: TeacherSubmissionDetail;
  /** The assignment's own items, which carry the correct answers. */
  assignmentItems: DeliveryAssignmentItem[] | undefined;
}) {
  const [fileError, setFileError] = useState<ActionFailure | null>(null);

  const openFile = async (fileId: string) => {
    setFileError(null);
    try {
      const { url } = await fetchTeacherSubmissionFileDownload(
        deliveryId,
        assignment.id,
        submission.id,
        fileId,
      );
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setFileError({
        error,
        overrides: {
          FORBIDDEN: "You don't have access to this file.",
          NOT_FOUND: 'This file could not be found.',
        },
      });
    }
  };

  const items = [...assignment.items].sort((a, b) => a.position - b.position);

  return (
    <section aria-label="Student answers" className="space-y-3">
      <h2 className="text-sm font-semibold text-brand-navy">Student answers</h2>
      {items.map((item, index) => {
        const answer = submission.answers.find(({ itemId }) => itemId === item.id);
        return (
          <article key={item.id} className="rounded-xl border border-gray-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold whitespace-pre-wrap text-brand-navy">
                {index + 1}. {item.prompt}
              </h3>
              <Badge variant="neutral">{ITEM_TYPE_LABELS[item.type]}</Badge>
            </div>
            {item.type === 'TEXT' && (
              <p className="mt-3 rounded-lg border border-teal-100 bg-teal-50 p-3 text-sm whitespace-pre-wrap text-gray-800">
                {answer?.answerText?.trim() ? answer.answerText : 'No text answer submitted.'}
              </p>
            )}
            {item.type === 'SINGLE_CHOICE' && (
              <ChoiceAnswer
                item={item}
                answer={answer}
                correctOptionId={
                  assignmentItems
                    ?.find(({ id }) => id === item.id)
                    ?.options.find((option) => option.isCorrect)?.id
                }
              />
            )}
            {item.type === 'FILE_UPLOAD' && (
              <SubmittedFiles
                files={submission.files.filter(({ itemId }) => itemId === item.id)}
                onOpen={(fileId) => void openFile(fileId)}
              />
            )}
          </article>
        );
      })}
      {fileError && <ActionError failure={fileError} />}
    </section>
  );
}
