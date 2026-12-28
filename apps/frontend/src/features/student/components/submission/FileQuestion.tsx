import { useCallback, useRef, type ReactNode } from 'react';
import type { StudentAssignmentItem } from '../../model/types';
import {
  allowedTypesLabel,
  answerControlId,
  fileSizeLimit,
  fileUploadConfig,
  formatFileSize,
} from '../../submission-validation';
import { QuestionCard, QuestionError } from './QuestionCard';
import type { SelectedFile } from './use-submission-files';

const ACCEPT: Record<string, string> = {
  PDF: '.pdf,application/pdf',
  IMAGE: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
};

/** Phone photos have names like IMG_2034, so the student needs to see which one it is. */
function PicturePreview({ file }: { file: File }) {
  const showFile = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => {
        URL.revokeObjectURL(url);
      };
    },
    [file],
  );
  return (
    <img ref={showFile} alt="" className="size-14 shrink-0 rounded-lg bg-gray-100 object-cover" />
  );
}

function statusText({ status, progress }: SelectedFile) {
  if (status === 'uploading') return `Uploading ${String(progress)}%`;
  if (status === 'succeeded') return 'Uploaded';
  if (status === 'failed') return 'Upload failed';
  return 'Ready to submit';
}

export function FileQuestion({
  item,
  files,
  isResubmission,
  error,
  disabled,
  onAdd,
  onRemove,
  children,
}: {
  item: StudentAssignmentItem;
  files: SelectedFile[];
  isResubmission: boolean;
  error: string | undefined;
  disabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
  /** The files of the last submission. */
  children?: ReactNode;
}) {
  const id = answerControlId(item);
  const inputRef = useRef<HTMLInputElement>(null);
  const config = fileUploadConfig(item.config);
  return (
    <QuestionCard>
      <label htmlFor={id} className="text-sm font-semibold whitespace-pre-wrap wrap-anywhere">
        {item.position}. {item.prompt}
      </label>
      {config ? (
        <p id={`${id}-rules`} className="mt-1 text-xs text-gray-600">
          File upload · Required · Up to {config.maxFiles} file{config.maxFiles === 1 ? '' : 's'} ·{' '}
          {allowedTypesLabel(config.allowedTypes)} · {formatFileSize(fileSizeLimit(config))} each
        </p>
      ) : (
        <p id={`${id}-rules`} className="mt-1 text-xs text-danger">
          This question isn&apos;t set up correctly. Tell your teacher.
        </p>
      )}
      {isResubmission && (
        <p className="mt-2 text-sm text-gray-700">
          Add all your files again. A new submission replaces the old one.
        </p>
      )}
      <input
        id={id}
        type="file"
        multiple={config !== null && config.maxFiles > 1}
        disabled={disabled || !config}
        accept={config?.allowedTypes.map((type) => ACCEPT[type]).join(',')}
        ref={inputRef}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-rules${error ? ` ${id}-error` : ''}`}
        onChange={(event) => {
          onAdd(Array.from(event.target.files ?? []));
          // Lets the student choose the same file again after removing it.
          event.target.value = '';
        }}
        className="mt-3 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border file:border-solid file:border-neutral-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-neutral-800 hover:file:bg-neutral-100"
      />
      {files.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {files.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm"
            >
              {entry.file.type.startsWith('image/') && <PicturePreview file={entry.file} />}
              <div className="min-w-0 flex-1">
                <p className="font-medium wrap-anywhere">{entry.file.name}</p>
                <p className="text-xs text-gray-600">
                  {formatFileSize(entry.file.size)} · {statusText(entry)}
                </p>
                {entry.status === 'uploading' && (
                  <progress
                    className="mt-1 h-1.5 w-full accent-brand-teal"
                    max={100}
                    value={entry.progress}
                    aria-label={`Uploading ${entry.file.name}`}
                  />
                )}
                {entry.error && <p className="mt-1 text-xs text-danger">{entry.error}</p>}
              </div>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${entry.file.name}`}
                  className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-danger outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
                  onClick={() => {
                    onRemove(entry.id);
                    // This button disappears, so keep the focus in the question.
                    inputRef.current?.focus();
                  }}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {children}
      <QuestionError id={`${id}-error`}>{error}</QuestionError>
    </QuestionCard>
  );
}
