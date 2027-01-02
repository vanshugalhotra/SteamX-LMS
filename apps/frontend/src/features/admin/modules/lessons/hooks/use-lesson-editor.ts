import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { ApiError } from '@/lib/api-client';
import {
  API_ERROR_CODE,
  getErrorMessage,
  getFieldErrors,
  getSupportRequestId,
  hasErrorCode,
} from '@/lib/api-errors';
import { moveItem } from '@/lib/move-item';
import type { Lesson, LessonContent, LessonContentBlock } from '../model/types';
import {
  countBlocks,
  findInvalidAccordionIds,
  findIncompleteBlockIds,
  findRefusedBlocks,
  insertBlock,
  canDuplicateBlock,
  duplicateBlock as cloneBlock,
  removeBlockById,
  setBlockField,
  summarizeBlockChanges,
  updateBlockById,
  type BlockContentField,
  type RefusedBlock,
} from '../model/blocks';
import { useSaveLessonContent, useUpdateLesson } from '../queries';
import type { Asset } from '@/features/admin/assets/model/types';
import { LESSON_MAX_BLOCKS } from '../config/lessons.config';

const UNDO_MS = 6000;

export function useLessonEditor(lesson: Lesson, content: LessonContent) {
  const [title, setTitle] = useState(lesson.title);
  const [savedTitle, setSavedTitle] = useState(lesson.title);
  const [blocks, setBlocks] = useState(content.blocks);
  const [savedBlocks, setSavedBlocks] = useState(content.blocks);
  const [version, setVersion] = useState(content.version);
  const [titleIssue, setTitleIssue] = useState('');
  const [error, setError] = useState<{
    message: string;
    conflict: boolean;
    requestId?: string;
  } | null>(null);

  const saveContent = useSaveLessonContent();
  const updateLesson = useUpdateLesson();
  const pending = saveContent.isPending || updateLesson.isPending;

  const [assets, setAssets] = useState(content.assets);
  const [savedAssets, setSavedAssets] = useState(content.assets);
  const [attempted, setAttempted] = useState(false);
  const [refusedBlocks, setRefusedBlocks] = useState<RefusedBlock[]>([]);
  const [resetKey, setResetKey] = useState(0);
  /** The blocks around the last removal. Undo is offered only until something else changes. */
  const [removal, setRemoval] = useState<{
    before: LessonContentBlock[];
    after: LessonContentBlock[];
  } | null>(null);
  const canUndoRemove = removal !== null && blocks === removal.after;

  useEffect(() => {
    if (!removal) return;
    const timer = setTimeout(() => {
      setRemoval(null);
    }, UNDO_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [removal]);

  const blocksChanged = useMemo(
    () => JSON.stringify(blocks) !== JSON.stringify(savedBlocks),
    [blocks, savedBlocks],
  );
  const hasChanges = title.trim() !== savedTitle || blocksChanged;
  const changes = useMemo(() => summarizeBlockChanges(savedBlocks, blocks), [savedBlocks, blocks]);
  const editCount = changes.total + (title.trim() !== savedTitle ? 1 : 0);

  const incompleteIds = useMemo(
    () => (attempted ? findIncompleteBlockIds(blocks) : []),
    [attempted, blocks],
  );
  const invalidAccordionIds = useMemo(
    () => (attempted ? findInvalidAccordionIds(blocks) : []),
    [attempted, blocks],
  );

  const changeTitle = (value: string) => {
    setTitle(value);
    setTitleIssue('');
  };
  /** Resolves to true once everything that changed has been saved. */
  const save = async (): Promise<boolean> => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setTitleIssue('Add a title for this lesson.');
      return false;
    }

    if (findIncompleteBlockIds(blocks).length > 0 || findInvalidAccordionIds(blocks).length > 0) {
      setAttempted(true);
      return false;
    }
    setAttempted(false);
    setTitleIssue('');
    setError(null);
    setRefusedBlocks([]);
    try {
      if (nextTitle !== savedTitle) {
        await updateLesson.mutateAsync({ id: lesson.id, body: { title: nextTitle } });
        setTitle(nextTitle);
        setSavedTitle(nextTitle);
      }
      if (blocksChanged) {
        const result = await saveContent.mutateAsync({
          id: lesson.id,
          body: { expectedVersion: version, blocks },
        });
        setBlocks(result.blocks);
        setAssets(result.assets);
        setSavedBlocks(result.blocks);
        setSavedAssets(result.assets);
        setVersion(result.version);
      }
      return true;
    } catch (e) {
      const titleError = getFieldErrors(e).title;
      if (titleError) {
        setTitleIssue(titleError);
        return false;
      }
      if (e instanceof ApiError && hasErrorCode(e, API_ERROR_CODE.INVALID_LESSON_CONTENT)) {
        const refused = findRefusedBlocks(blocks, e.details);
        setRefusedBlocks(refused);
        if (refused.length > 0) return false;
      }
      setError({
        conflict: hasErrorCode(e, API_ERROR_CODE.VERSION_CONFLICT),
        requestId: getSupportRequestId(e),
        message: getErrorMessage(e, {
          VERSION_CONFLICT: 'This lesson changed while you were editing.',
        }),
      });
      return false;
    }
  };

  const addBlock = (block: LessonContentBlock, index?: number) => {
    setAttempted(false);
    setBlocks((c) => (countBlocks(c) >= LESSON_MAX_BLOCKS ? c : insertBlock(c, block, index)));
  };
  const addColumnBlock = (parentId: string, column: 0 | 1, child: LessonContentBlock) => {
    setAttempted(false);
    setBlocks((current) => {
      if (countBlocks(current) >= LESSON_MAX_BLOCKS) return current;
      return updateBlockById(current, parentId, (block) => {
        if (block.type !== 'TWO_COLUMN') return block;
        const columns = block.columns ?? [null, null];
        if (columns[column]) return block;
        const next: [LessonContentBlock | null, LessonContentBlock | null] = [...columns];
        next[column] = child;
        return { ...block, columns: next };
      });
    });
  };
  const removeBlock = (id: string) => {
    const after = removeBlockById(blocks, id);
    setRemoval({ before: blocks, after });
    setBlocks(after);
  };
  const undoRemove = () => {
    if (!removal || !canUndoRemove) return;
    setBlocks(removal.before);
    setRemoval(null);
  };
  const duplicate = (id: string) => {
    setBlocks((current) => {
      const index = current.findIndex((block) => block.id === id);
      if (index < 0) return current;
      if (!canDuplicateBlock(current, current[index])) return current;
      return insertBlock(current, cloneBlock(current[index]), index + 1);
    });
    setAttempted(false);
  };
  const move = (index: number, direction: -1 | 1) => {
    setBlocks((c) => moveItem(c, index, index + direction));
  };
  const reorder = (fromIndex: number, toIndex: number) => {
    setBlocks((c) => moveItem(c, fromIndex, toIndex));
  };
  const updateRichText = (id: string, doc: JSONContent) => {
    setBlocks((c) =>
      updateBlockById(c, id, (block) => {
        if (block.type === 'ACCORDION') {
          return {
            ...block,
            content: { ...block.content, body: { format: 'tiptap', doc } },
          };
        }
        return { ...block, content: { format: 'tiptap', doc } };
      }),
    );
  };
  const updateBlock = (id: string, update: (block: LessonContentBlock) => LessonContentBlock) => {
    setBlocks((c) => updateBlockById(c, id, update));
  };
  const attachAsset = (id: string, asset: Asset) => {
    setAssets((c) => ({ ...c, [asset.id]: asset }));
    updateBlock(id, (b) => ({ ...b, assetId: asset.id }));
  };
  const setField = (id: string, key: BlockContentField, value: string) => {
    updateBlock(id, (b) => setBlockField(b, key, value));
  };
  const setAccordionTitle = (id: string, title: string) => {
    updateBlock(id, (block) => ({
      ...block,
      content: { ...block.content, title },
    }));
  };
  const discardChanges = () => {
    setTitle(savedTitle);
    setBlocks(savedBlocks);
    setAssets(savedAssets);
    setTitleIssue('');
    setError(null);
    setRefusedBlocks([]);
    setAttempted(false);
    setRemoval(null);
    setResetKey((current) => current + 1);
  };

  return {
    title,
    setTitle: changeTitle,
    titleIssue,
    blocks,
    version,
    error,
    pending,
    hasChanges,
    changes,
    editCount,
    resetKey,
    discardChanges,
    save,
    addBlock,
    addColumnBlock,
    removeBlock,
    duplicate,
    canUndoRemove,
    undoRemove,
    move,
    reorder,
    updateRichText,
    assets,
    updateBlock,
    incompleteIds,
    invalidAccordionIds,
    refusedBlocks,
    attachAsset,
    setField,
    setAccordionTitle,
  };
}
