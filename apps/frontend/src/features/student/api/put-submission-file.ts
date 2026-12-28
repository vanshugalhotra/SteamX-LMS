import { putToStorage } from '@/lib/put-to-storage';
import type { StudentSubmissionUploadInstructions } from '../model/types';

export class SubmissionFilePutError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'SubmissionFilePutError';
    this.status = status;
  }
}

export function putSubmissionFile(
  upload: StudentSubmissionUploadInstructions,
  file: File,
  onProgress: (percent: number) => void,
) {
  return putToStorage(upload, file, onProgress, SubmissionFilePutError);
}
