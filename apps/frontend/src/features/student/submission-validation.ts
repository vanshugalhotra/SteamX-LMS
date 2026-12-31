/** Checks of a submission before it is sent. The API repeats all of them. */
import { plural } from '@/lib/plural';
import type { StudentAssignmentItem, StudentSubmissionAnswerPayload } from './model/types';

const DEFAULT_TEXT_MAX_LENGTH = 20_000;

export function textMaxLength({ config }: StudentAssignmentItem) {
  if (
    config &&
    typeof config === 'object' &&
    'maxLength' in config &&
    typeof config.maxLength === 'number'
  ) {
    return config.maxLength;
  }
  return DEFAULT_TEXT_MAX_LENGTH;
}

const MEBIBYTE = 1024 * 1024;
const MAX_SUBMISSION_FILE_BYTES = 25 * MEBIBYTE;

interface StudentFileUploadConfig {
  maxFiles: number;
  maxSizeMb: number;
  allowedTypes: string[];
}

export function fileUploadConfig(itemConfig: unknown): StudentFileUploadConfig | null {
  if (
    itemConfig === null ||
    typeof itemConfig !== 'object' ||
    Array.isArray(itemConfig) ||
    !('maxFiles' in itemConfig) ||
    !('maxSizeMb' in itemConfig) ||
    !('allowedTypes' in itemConfig) ||
    typeof itemConfig.maxFiles !== 'number' ||
    typeof itemConfig.maxSizeMb !== 'number' ||
    !Array.isArray(itemConfig.allowedTypes) ||
    !itemConfig.allowedTypes.every((type) => typeof type === 'string')
  ) {
    return null;
  }
  return {
    maxFiles: itemConfig.maxFiles,
    maxSizeMb: itemConfig.maxSizeMb,
    allowedTypes: itemConfig.allowedTypes,
  };
}

export function fileSizeLimit({ maxSizeMb }: StudentFileUploadConfig) {
  return Math.min(maxSizeMb * MEBIBYTE, MAX_SUBMISSION_FILE_BYTES);
}

export function tooManyFilesMessage({ maxFiles }: StudentFileUploadConfig) {
  return `Choose no more than ${plural(maxFiles, 'file')} for this question.`;
}

/** The input that takes the focus when the answer of this question is missing. */
export const answerControlId = ({ id }: { id: string }) => `answer-${id}`;

function validateItem(
  item: StudentAssignmentItem,
  answer: string,
  fileCount: number,
): string | undefined {
  if (item.type === 'TEXT') {
    const text = answer.trim();
    const maxLength = textMaxLength(item);
    if (!text) return 'Write an answer.';
    if (text.length > maxLength) return `Use at most ${maxLength.toLocaleString()} characters.`;
    return undefined;
  }
  if (item.type === 'SINGLE_CHOICE') {
    return item.options.some(({ id }) => id === answer) ? undefined : 'Select one option.';
  }
  const config = fileUploadConfig(item.config);
  if (!config) return "This question isn't set up correctly. Tell your teacher.";
  if (fileCount === 0) return 'Add at least one file.';
  return fileCount > config.maxFiles ? tooManyFilesMessage(config) : undefined;
}

/** One message per question that is not ready to submit. */
export function validateSubmission(
  items: StudentAssignmentItem[],
  answers: Record<string, string>,
  files: Partial<Record<string, unknown[]>>,
): Record<string, string> {
  return Object.fromEntries(
    items.flatMap((item) => {
      const error = validateItem(item, answers[item.id] ?? '', files[item.id]?.length ?? 0);
      return error ? [[item.id, error]] : [];
    }),
  );
}

export function toAnswerPayload(
  items: StudentAssignmentItem[],
  answers: Record<string, string>,
): StudentSubmissionAnswerPayload[] {
  return items.flatMap(({ id, type }) => {
    if (type === 'FILE_UPLOAD') return [];
    const answer = (answers[id] ?? '').trim();
    return [
      type === 'TEXT'
        ? { itemId: id, answerText: answer }
        : { itemId: id, selectedOptionId: answer },
    ];
  });
}

const HEIC_EXTENSIONS = new Set(['heic', 'heif']);

const PPTX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** Some browsers report no type for a PPTX when PowerPoint is not installed. */
export function studentFileMimeType(file: File) {
  const mimeType = file.type.trim().toLowerCase();
  return !mimeType && file.name.toLowerCase().endsWith('.pptx') ? PPTX_MIME_TYPE : mimeType;
}

const MIME_BY_CATEGORY: Record<string, Set<string>> = {
  PDF: new Set(['application/pdf']),
  IMAGE: new Set(['image/jpeg', 'image/png', 'image/webp']),
  PPTX: new Set([PPTX_MIME_TYPE]),
};

const EXTENSION_BY_CATEGORY: Record<string, Set<string>> = {
  PDF: new Set(['pdf']),
  IMAGE: new Set(['jpg', 'jpeg', 'png', 'webp']),
  PPTX: new Set(['pptx']),
};

export function validateStudentFile(file: File, config: StudentFileUploadConfig): string | null {
  if (file.name.length > 255) {
    return 'The filename must be 255 characters or fewer.';
  }
  if (file.size <= 0) {
    return 'The file is empty. Choose a non-empty file.';
  }
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (HEIC_EXTENSIONS.has(extension)) {
    return "iPhone photo format (HEIC) isn't supported. Save it as JPG first, or take a screenshot of it.";
  }
  const mimeType = studentFileMimeType(file);
  const allowedMimeTypes = config.allowedTypes.flatMap((category) =>
    Array.from(MIME_BY_CATEGORY[category] ?? []),
  );
  const allowedExtensions = config.allowedTypes.flatMap((category) =>
    Array.from(EXTENSION_BY_CATEGORY[category] ?? []),
  );
  if (!mimeType || !allowedMimeTypes.includes(mimeType) || !allowedExtensions.includes(extension)) {
    return `Choose an allowed file type: ${allowedTypesLabel(config.allowedTypes)}.`;
  }
  const sizeLimit = fileSizeLimit(config);
  if (file.size > sizeLimit) {
    return `This file exceeds the ${formatFileSize(sizeLimit)} limit.`;
  }
  return null;
}

export function allowedTypesLabel(allowedTypes: string[]) {
  const names = [
    ...(allowedTypes.includes('PDF') ? ['PDF'] : []),
    ...(allowedTypes.includes('IMAGE') ? ['JPG', 'PNG', 'WebP'] : []),
    ...(allowedTypes.includes('PPTX') ? ['PowerPoint (.pptx)'] : []),
  ];
  if (names.length === 0) return 'a supported file';
  return names.join(', ').replace(/, ([^,]+)$/, ' or $1');
}

export function formatFileSize(bytes: number) {
  if (bytes >= MEBIBYTE && bytes % MEBIBYTE === 0) return `${String(bytes / MEBIBYTE)} MiB`;
  return `${String(Math.ceil(bytes / 1024))} KiB`;
}
