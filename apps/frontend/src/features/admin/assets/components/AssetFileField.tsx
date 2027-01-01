import { formatFileSize } from '@/lib/file-size';
import { useId, useRef, useState, type DragEvent } from 'react';
import { CircleAlert, CloudUpload, File as FileIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { getAssetPresentation } from '../config/assets.config';
import { ASSET_UPLOAD_LIMITS } from '../config/upload-validation';
import type { AssetUpload } from '../hooks/use-asset-upload';
import { LocalImage } from './LocalImage';

const LIMITS = [
  { formats: 'JPG, PNG, WebP', size: ASSET_UPLOAD_LIMITS.image },
  { formats: 'PDF', size: ASSET_UPLOAD_LIMITS.pdf },
  { formats: 'MP4', size: ASSET_UPLOAD_LIMITS.video },
];

interface AssetFileFieldProps {
  upload: AssetUpload;
  /** Shown when the form is sent without a file. */
  missingError: string | undefined;
}

/** Drop area that turns into the chosen file. Another file can be dropped on either. */
export function AssetFileField({ upload, missingError }: AssetFileFieldProps) {
  const { file, isValidating, fileSelectionDisabled: disabled } = upload;
  const id = useId();
  const errorId = `${id}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  // Moving over a child also fires `dragleave`, so count how deep the pointer is.
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const error = upload.fileError ?? missingError;

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (!disabled) void upload.chooseFile(event.dataTransfer.files[0]);
  };

  return (
    <div
      // The input is invisible, so its label shows the focus ring.
      className="group relative mb-6"
      onDragEnter={(event) => {
        event.preventDefault();
        if (disabled) return;
        dragDepth.current += 1;
        setIsDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        setIsDragging(dragDepth.current > 0);
      }}
      onDrop={handleDrop}
    >
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-neutral-800">
        File{' '}
        <span aria-hidden="true" className="text-danger">
          *
        </span>
      </label>
      <input
        ref={inputRef}
        id={id}
        className="sr-only"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4"
        required
        disabled={disabled}
        aria-label="Choose an asset file"
        aria-invalid={error !== undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          void upload.chooseFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {file ? (
        <div
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-lg border p-3',
            isDragging
              ? 'border-primary bg-primary-tint'
              : error
                ? 'border-danger/40'
                : 'border-border bg-neutral-50',
          )}
        >
          <FileThumb upload={upload} file={file} />
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate text-sm font-semibold text-neutral-900" title={file.name}>
              {file.name}
            </p>
            <p className="mt-0.5 text-xs text-neutral-600" role="status">
              {isValidating ? 'Checking the file…' : formatFileSize(file.size)}
            </p>
          </div>
          {!disabled && (
            <div className="flex items-center gap-1">
              <label
                htmlFor={id}
                className={cn(
                  buttonVariants({ variant: 'secondary', size: 'sm' }),
                  'cursor-pointer group-has-[input:focus-visible]:outline-2 group-has-[input:focus-visible]:outline-offset-2 group-has-[input:focus-visible]:outline-ring',
                )}
              >
                Change file
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove selected file"
                onClick={() => {
                  upload.removeSelectedFile();
                  // This button is gone now.
                  inputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <label
          htmlFor={id}
          className={cn(
            'flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed px-4 py-10 text-center transition-colors group-has-[input:focus-visible]:outline-2 group-has-[input:focus-visible]:outline-offset-2 group-has-[input:focus-visible]:outline-ring hover:border-teal-600 hover:bg-teal-100 motion-reduce:transition-none',
            isDragging
              ? 'border-primary bg-primary-tint'
              : error
                ? 'border-danger bg-white'
                : 'border-teal-500 bg-teal-50',
          )}
        >
          <span
            aria-hidden="true"
            className="grid size-14 place-items-center rounded-full bg-teal-500 text-neutral-900"
          >
            <CloudUpload className="size-7" strokeWidth={1.75} />
          </span>
          <span className="mt-3 text-base font-semibold text-neutral-900">
            {isDragging ? (
              'Drop your file here'
            ) : (
              <>
                Drag a file here or <span className="text-primary underline">browse</span>
              </>
            )}
          </span>
          <span className="mt-4 flex flex-wrap justify-center gap-2 text-xs text-neutral-600">
            {LIMITS.map(({ formats, size }) => (
              <span
                key={formats}
                className="rounded-sm border border-border bg-white px-2 py-1 whitespace-nowrap"
              >
                <span className="font-semibold text-neutral-800">{formats}</span> up to{' '}
                {formatFileSize(size)}
              </span>
            ))}
          </span>
          <span className="mt-3 text-xs text-neutral-600">
            Have a PowerPoint? Save it as a PDF first.
          </span>
        </label>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-sm text-danger-ink"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

/** The image itself, so the admin sees that it is the right one, or an icon for the type. */
function FileThumb({ upload, file }: { upload: AssetUpload; file: File }) {
  const { validatedFile } = upload;
  if (validatedFile?.type === 'IMAGE') {
    return (
      <LocalImage
        file={file}
        alt=""
        className="size-14 shrink-0 rounded-sm bg-white object-cover"
      />
    );
  }
  const Icon = validatedFile
    ? getAssetPresentation(validatedFile.type, validatedFile.mimeType).icon
    : FileIcon;
  return (
    <span
      aria-hidden="true"
      className="grid size-14 shrink-0 place-items-center rounded-sm bg-primary-tint text-primary-dark"
    >
      <Icon className="size-6" strokeWidth={1.75} />
    </span>
  );
}
