import { formatFileSize } from '@/lib/file-size';
import { useCallback, useRef, type ReactNode } from 'react';
import { CloudUpload, FileText } from 'lucide-react';
import { plural } from '@/lib/plural';
import type { StudentAssignmentItem } from '../../model/types';
import {
  allowedTypesLabel,
  answerControlId,
  fileSizeLimit,
  fileUploadConfig,
} from '../../model/submission-validation';
import { promptClass, QuestionCard, QuestionError, QuestionNumber } from './QuestionCard';
import type { SelectedFile } from './use-submission-files';

const ACCEPT: Record<string, string> = {
  PDF: '.pdf,application/pdf',
  IMAGE: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
  PPTX: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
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
    <img
      ref={showFile}
      alt=""
      className="size-10 shrink-0 sm:size-14 rounded-lg bg-neutral-100 object-cover"
    />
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
    <QuestionCard position={item.position} answered={files.length > 0}>
      <label htmlFor={id} className={promptClass}>
        <QuestionNumber position={item.position} />
        {item.prompt}
      </label>
      {!config && (
        <p id={`${id}-rules`} className="mt-1 text-sm text-danger">
          This question isn&apos;t set up correctly. Tell your teacher.
        </p>
      )}
      {isResubmission && (
        <p className="mt-1 text-sm text-neutral-600">
          Add all your files again. A new submission replaces the old one.
        </p>
      )}
      {/* The input covers the whole box, so a click or a dropped file anywhere on it works. */}
      <div className="relative mt-4 flex flex-col items-center gap-1 rounded-lg border-2 border-dashed border-neutral-300 px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-tint has-disabled:pointer-events-none has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-aria-invalid:border-danger">
        <CloudUpload className="size-8 text-primary" strokeWidth={1.5} aria-hidden="true" />
        <span aria-hidden="true" className="text-base">
          <span className="font-semibold text-primary">
            {config && config.maxFiles > 1 ? 'Choose files' : 'Choose a file'}
          </span>
          <span className="pointer-coarse:hidden">
            {' '}
            or drop {config && config.maxFiles > 1 ? 'them' : 'it'} here
          </span>
        </span>
        {config && (
          <span id={`${id}-rules`} className="text-sm text-neutral-600">
            Up to {plural(config.maxFiles, 'file')} · {allowedTypesLabel(config.allowedTypes)} ·{' '}
            {formatFileSize(fileSizeLimit(config))} each
          </span>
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
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>
      {files.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {files.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm"
            >
              {entry.file.type.startsWith('image/') ? (
                <PicturePreview file={entry.file} />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 sm:size-14 place-items-center rounded-lg bg-neutral-100 text-neutral-700"
                >
                  <FileText className="size-6" strokeWidth={1.5} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium wrap-anywhere">{entry.file.name}</p>
                <p className="text-neutral-600">
                  {formatFileSize(entry.file.size)} · {statusText(entry)}
                </p>
                {entry.status === 'uploading' && (
                  <progress
                    className="mt-1 h-1.5 w-full accent-primary"
                    max={100}
                    value={entry.progress}
                    aria-label={`Uploading ${entry.file.name}`}
                  />
                )}
                {entry.error && <p className="mt-1 text-danger">{entry.error}</p>}
              </div>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${entry.file.name}`}
                  className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-danger outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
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
