/** The questions of an assignment with one student's answers. */
import { useState } from 'react';
import {
  CircleCheck,
  CircleX,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { QuestionTypeTile } from '@/features/assignments/components/QuestionTypeTile';
import { ITEM_TYPE_LABELS } from '@/features/assignments/model/labels';
import { cn } from '@/lib/utils';
import { fetchTeacherSubmissionFileDownload } from '../api/api';
import type {
  DeliveryAssignmentItem,
  TeacherSubmissionDetail,
  TeacherSubmissionFile,
  TeacherSubmissionItem,
} from '../model/types';
import { formatSubmissionFileSize } from '../submission-file-size';

/** Every option, so the teacher sees the chosen one next to the correct one. */
function ChoiceAnswer({
  item,
  selectedId,
  correctId,
}: {
  item: TeacherSubmissionItem;
  selectedId: string | null | undefined;
  /** Undefined until the assignment is loaded; then the answer is shown without a mark. */
  correctId: string | undefined;
}) {
  const options = [...item.options].sort((a, b) => a.position - b.position);
  return (
    <>
      {!selectedId && <p className="mt-3 text-sm text-neutral-600">No answer selected.</p>}
      <ul className="mt-3 space-y-2">
        {options.map(({ id, text }) => {
          const selected = id === selectedId;
          const correct = id === correctId;
          const wrong = selected && correctId !== undefined && !correct;
          return (
            <li
              key={id}
              className={cn(
                'flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm wrap-anywhere',
                correct && 'border-success bg-success-tint',
                wrong && 'border-danger bg-danger-tint',
                selected && !correct && !wrong && 'border-primary bg-primary-tint',
                !selected && !correct && 'border-border text-neutral-600',
              )}
            >
              <span className={cn(selected && 'font-medium text-neutral-900')}>{text}</span>
              <span className="ml-auto flex flex-wrap gap-2">
                {selected && (
                  <Badge variant={wrong ? 'danger' : correct ? 'success' : 'neutral'}>
                    {wrong && <CircleX className="size-3.5" aria-hidden="true" />}
                    Student&apos;s answer
                  </Badge>
                )}
                {correct && (
                  <Badge variant="success">
                    <CircleCheck className="size-3.5" aria-hidden="true" />
                    Correct answer
                  </Badge>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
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
    return <p className="mt-3 text-sm text-neutral-600">No files were submitted.</p>;
  }
  return (
    <ul className="mt-3 space-y-2">
      {files.map((file) => {
        // The API sends a PowerPoint as a download, because browsers can't show it.
        const opensInTab =
          file.mimeType === 'application/pdf' || file.mimeType.startsWith('image/');
        const action = opensInTab ? 'Open' : 'Download';
        const Icon = file.mimeType.startsWith('image/') ? ImageIcon : FileText;
        return (
          <li
            key={file.id}
            className="flex items-center gap-3 rounded-lg border border-border bg-neutral-50 p-3"
          >
            <Icon
              className="size-5 shrink-0 text-neutral-600"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium wrap-anywhere text-neutral-900">{file.filename}</p>
              <p className="text-xs text-neutral-600">{formatSubmissionFileSize(file.sizeBytes)}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              aria-label={`${action} ${file.filename}`}
              onClick={() => {
                onOpen(file.id);
              }}
            >
              {opensInTab ? <ExternalLink aria-hidden="true" /> : <Download aria-hidden="true" />}
              {action}
            </Button>
          </li>
        );
      })}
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
    // Open the tab now, inside the click: mobile browsers block window.open after an await.
    // Without the noopener feature the handle is returned, so cut the opener link by hand.
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      const { url } = await fetchTeacherSubmissionFileDownload(
        deliveryId,
        assignment.id,
        submission.id,
        fileId,
      );
      if (tab) tab.location.href = url;
      else window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      tab?.close();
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
    <section aria-label="Student answers" className="divide-y divide-border">
      {items.map((item, index) => {
        const answer = submission.answers.find(({ itemId }) => itemId === item.id);
        const text = answer?.answerText?.trim() ? answer.answerText : null;
        return (
          <article key={item.id} className="p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <QuestionTypeTile type={item.type} className="size-9" />
              <div className="min-w-0 flex-1">
                <h3 className="font-sans text-sm font-semibold wrap-anywhere whitespace-pre-wrap text-neutral-900">
                  {index + 1}. {item.prompt}
                </h3>
                <p className="mt-0.5 text-xs text-neutral-600">{ITEM_TYPE_LABELS[item.type]}</p>
              </div>
            </div>
            {item.type === 'TEXT' &&
              (text ? (
                <p className="mt-3 max-w-[75ch] rounded-r-lg border-l-4 border-primary bg-neutral-50 p-4 text-base wrap-anywhere whitespace-pre-wrap text-neutral-900">
                  {text}
                </p>
              ) : (
                <p className="mt-3 text-sm text-neutral-600">No text answer submitted.</p>
              ))}
            {item.type === 'SINGLE_CHOICE' && (
              <ChoiceAnswer
                item={item}
                selectedId={answer?.selectedOptionId}
                correctId={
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
      {fileError && (
        <div className="p-4 sm:p-5">
          <ActionError failure={fileError} />
        </div>
      )}
    </section>
  );
}
