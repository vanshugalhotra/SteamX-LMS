/** Files chosen for the upload questions, and their upload to storage. */
import { useEffect, useRef, useState } from 'react';
import { getErrorMessageWithRef } from '@/lib/api-errors';
import { isAbortError } from '@/lib/put-to-storage';
import { initializeStudentSubmissionUpload } from '../../api/api';
import { putSubmissionFile, SubmissionFilePutError } from '../../api/put-submission-file';
import type { StudentAssignmentItem } from '../../model/types';
import {
  fileUploadConfig,
  studentFileMimeType,
  tooManyFilesMessage,
  validateStudentFile,
} from '../../model/submission-validation';

export interface SelectedFile {
  id: string;
  file: File;
  status: 'selected' | 'uploading' | 'succeeded' | 'failed';
  progress: number;
  pendingKey?: string;
  error?: string;
}

function uploadErrorMessage(error: unknown) {
  if (!(error instanceof SubmissionFilePutError)) return getErrorMessageWithRef(error);
  return error.status
    ? 'The upload failed. Try again.'
    : 'The upload could not be completed. Check your connection and try again.';
}

export function useSubmissionFiles(deliveryId: string, assignmentId: string) {
  const [files, setFiles] = useState<Record<string, SelectedFile[]>>({});
  const nextId = useRef(0);
  const currentUpload = useRef<{ abort: () => void } | null>(null);
  const cancelled = useRef(false);

  const cancel = () => {
    cancelled.current = true;
    currentUpload.current?.abort();
  };
  // A cancel can also arrive between two files or before the transfer starts.
  const stopIfCancelled = () => {
    if (cancelled.current) throw new DOMException('Upload canceled.', 'AbortError');
  };

  // Leaving the page stops the running upload.
  useEffect(() => cancel, []);

  const patch = (id: string, changes: Partial<SelectedFile>) => {
    setFiles((current) =>
      Object.fromEntries(
        Object.entries(current).map(([itemId, list]) => [
          itemId,
          list.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)),
        ]),
      ),
    );
  };

  /** Adds the valid files. Returns the message for the ones it refused, or an empty string. */
  const add = (item: StudentAssignmentItem, incoming: File[]): string => {
    const config = fileUploadConfig(item.config);
    if (!config || incoming.length === 0) return '';
    // With room for one file, choosing another one replaces it.
    const kept = config.maxFiles === 1 ? [] : (files[item.id] ?? []);
    if (kept.length + incoming.length > config.maxFiles) return tooManyFilesMessage(config);

    const errors: string[] = [];
    const accepted: SelectedFile[] = [];
    for (const file of incoming) {
      const error = validateStudentFile(file, config);
      if (error) errors.push(`${file.name}: ${error}`);
      else {
        nextId.current += 1;
        accepted.push({
          id: `file-${String(nextId.current)}`,
          file,
          status: 'selected',
          progress: 0,
        });
      }
    }
    if (accepted.length > 0) {
      setFiles((current) => ({ ...current, [item.id]: [...kept, ...accepted] }));
    }
    return errors.join(' ');
  };

  const remove = (itemId: string, id: string) => {
    setFiles((current) => ({
      ...current,
      [itemId]: (current[itemId] ?? []).filter((entry) => entry.id !== id),
    }));
  };

  /** Moves chosen files to the new ids of their questions. They are uploaded again. */
  const move = (itemIds: Record<string, string>) => {
    setFiles((current) =>
      Object.fromEntries(
        Object.entries(current).map(([itemId, list]) =>
          itemId in itemIds
            ? [
                itemIds[itemId],
                list.map(({ id, file }): SelectedFile => ({
                  id,
                  file,
                  status: 'selected',
                  progress: 0,
                })),
              ]
            : [itemId, list],
        ),
      ),
    );
  };

  /** Uploads one file and returns its pending key. */
  const upload = async (itemId: string, { id, file }: SelectedFile) => {
    patch(id, { status: 'uploading', progress: 0, error: undefined });
    try {
      const instructions = await initializeStudentSubmissionUpload(
        deliveryId,
        assignmentId,
        itemId,
        { filename: file.name, mimeType: studentFileMimeType(file), sizeBytes: file.size },
      );
      stopIfCancelled();
      const task = putSubmissionFile(instructions, file, (progress) => {
        patch(id, { progress });
      });
      currentUpload.current = task;
      await task.promise;
      const { pendingKey } = instructions;
      patch(id, { status: 'succeeded', progress: 100, pendingKey });
      return pendingKey;
    } catch (error) {
      patch(
        id,
        isAbortError(error)
          ? { status: 'selected', progress: 0 }
          : { status: 'failed', progress: 0, error: uploadErrorMessage(error) },
      );
      throw error;
    } finally {
      currentUpload.current = null;
    }
  };

  /**
   * Uploads what is not uploaded yet, one file at a time, and returns the payload's file groups.
   * Stops at the first failure and throws it. Cancelling, or leaving the page, throws an AbortError.
   * Files of a question that is not in `itemIds` any more are kept, but not sent.
   */
  const uploadAll = async (itemIds: string[]) => {
    cancelled.current = false;
    const groups: { itemId: string; files: { pendingKey: string; filename: string }[] }[] = [];
    for (const itemId of itemIds) {
      const list = files[itemId] ?? [];
      const uploaded: { pendingKey: string; filename: string }[] = [];
      for (const entry of list) {
        stopIfCancelled();
        const pendingKey = entry.pendingKey ?? (await upload(itemId, entry));
        uploaded.push({ pendingKey, filename: entry.file.name });
      }
      if (uploaded.length > 0) groups.push({ itemId, files: uploaded });
    }
    stopIfCancelled();
    return groups;
  };

  /** After the storage dropped expired uploads, the next submit sends every file again. */
  const forgetUploads = () => {
    setFiles((current) =>
      Object.fromEntries(
        Object.entries(current).map(([itemId, list]) => [
          itemId,
          list.map(({ id, file }): SelectedFile => ({ id, file, status: 'selected', progress: 0 })),
        ]),
      ),
    );
  };

  return {
    files,
    hasFiles: Object.values(files).some((list) => list.length > 0),
    isUploading: Object.values(files).some((list) =>
      list.some(({ status }) => status === 'uploading'),
    ),
    add,
    remove,
    move,
    uploadAll,
    cancel,
    forgetUploads,
  };
}
