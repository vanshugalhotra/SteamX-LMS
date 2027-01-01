// Lesson builder: header, canvas and side panel in Edit mode, the student view in Preview mode.
import { useEffect, useMemo, useRef, useState } from 'react';
import { LessonContentView } from '@/components/lesson-content/LessonContentView';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RequestId } from '@/components/ui/error-state';
import { useAssetAccess } from '@/features/admin/assets/queries';
import type { Asset } from '@/features/admin/assets/model/types';
import { scrollToElement } from '@/lib/scroll';
import { useLessonEditor } from '../hooks/useLessonEditor';
import { blockAnchorId, getBlockLabel, listBlockIssues } from '../model/blocks';
import type { LessonLocation } from '../model/lesson-location';
import type { Lesson, LessonContent } from '../model/types';
import { BlockList } from './BlockList';
import { LessonEditorHeader, type LessonEditorView, type SaveState } from './LessonEditorHeader';
import { LessonEditorSidebar } from './LessonEditorSidebar';
import '@/components/lesson-content/lesson-content.css';
import './lesson-editor.css';

const NOTICE_MS = 2400;
/** px, including its border. */
const ADMIN_TOP_BAR_HEIGHT = 77;

const useAdminAssetUrl = (assetId: string) => useAssetAccess(assetId);

interface Notice {
  id: number;
  message: string;
  /** Save notices show a check mark and the new version number. */
  saved?: boolean;
}

export function LessonEditor({
  lesson,
  content,
  location,
  initialView = 'edit',
  onReload,
}: {
  lesson: Lesson;
  content: LessonContent;
  location?: LessonLocation;
  initialView?: LessonEditorView;
  onReload: () => void;
}) {
  const editor = useLessonEditor(lesson, content);
  const [view, setView] = useState<LessonEditorView>(initialView);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [reloadOpen, setReloadOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(content.blocks.at(0)?.id ?? null);
  const [justSaved, setJustSaved] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const issues = useMemo(
    () =>
      listBlockIssues(
        editor.blocks,
        editor.incompleteIds,
        editor.invalidAccordionIds,
        editor.refusedBlocks,
      ),
    [editor.blocks, editor.incompleteIds, editor.invalidAccordionIds, editor.refusedBlocks],
  );
  const invalidAnchorIds = useMemo(() => new Set(issues.map((issue) => issue.anchorId)), [issues]);

  const saveState: SaveState = editor.pending
    ? 'saving'
    : editor.error?.conflict
      ? 'conflict'
      : issues.length > 0
        ? 'invalid'
        : editor.hasChanges
          ? 'unsaved'
          : editor.blocks.length === 0
            ? 'empty'
            : 'saved';

  // The outline, the student contents list and jumps to a block or heading stay below the sticky bars.
  useEffect(() => {
    const header = headerRef.current;
    const root = rootRef.current;
    if (!header || !root || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(() => {
      const { position, top } = getComputedStyle(header);
      const offset =
        position === 'sticky' ? parseFloat(top) + header.offsetHeight : ADMIN_TOP_BAR_HEIGHT;
      root.style.setProperty('--lx-sticky-offset', `${String(offset)}px`);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);

  const showNotice = (message: string, saved = false) => {
    setNotice({ id: Date.now(), message, saved });
  };

  const save = async () => {
    const saved = await editor.save();
    setJustSaved(saved);
    if (saved) showNotice('Lesson saved', true);
    // The reason a save failed is shown in the Edit view.
    else setView('edit');
    return saved;
  };

  const reload = () => {
    if (editor.hasChanges) setReloadOpen(true);
    else onReload();
  };

  const goToBlock = (anchorId: string) => {
    setSelectedId(anchorId);
    const target = document.getElementById(blockAnchorId(anchorId));
    if (target) scrollToElement(target);
  };

  return (
    <div ref={rootRef} className="lesson-ui min-w-0">
      <LessonEditorHeader
        ref={headerRef}
        lesson={lesson}
        location={location}
        title={editor.title}
        titleIssue={editor.titleIssue}
        version={editor.version}
        state={saveState}
        editCount={editor.editCount}
        issueCount={issues.length}
        justSaved={justSaved && !editor.hasChanges}
        view={view}
        onViewChange={setView}
        onTitleChange={editor.setTitle}
        onDiscard={() => {
          setDiscardOpen(true);
        }}
        onSave={() => void save()}
        onReload={reload}
      />

      {lesson.status === 'ARCHIVED' && (
        <Alert variant="warning" className="mt-4">
          Archived. Deliveries that already have this lesson still show your edits.
        </Alert>
      )}

      {view === 'edit' ? (
        <div className="le-grid">
          <section aria-label="Lesson canvas" className="min-w-0">
            {issues.length > 0 && (
              <div className="le-banner" role="alert">
                <LessonIcon name="warning" />
                <div>
                  <b>
                    {issues.length === 1
                      ? '1 block needs attention before this lesson can be saved.'
                      : `${String(issues.length)} blocks need attention before this lesson can be saved.`}
                  </b>
                  <br />
                  {issues.map((issue, index) => (
                    <span key={issue.blockId}>
                      {index > 0 && ' · '}
                      <a
                        href={`#${blockAnchorId(issue.anchorId)}`}
                        onClick={(event) => {
                          event.preventDefault();
                          goToBlock(issue.anchorId);
                        }}
                      >
                        {issue.message}
                      </a>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {editor.error && (
              <div
                className={editor.error.conflict ? 'le-banner le-banner-conflict' : 'le-banner'}
                role="alert"
              >
                <LessonIcon name="warning" />
                <div>
                  <b>{editor.error.message}</b>
                  {editor.error.conflict && (
                    <p className="m-0">
                      Copy your changes before you reload, or you will lose them.
                    </p>
                  )}
                  {editor.error.requestId && <RequestId requestId={editor.error.requestId} />}
                </div>
                {editor.error.conflict && (
                  <button type="button" className="lx-btn lx-btn-pr" onClick={reload}>
                    <LessonIcon name="reload" />
                    Reload latest version
                  </button>
                )}
              </div>
            )}
            <BlockList
              key={editor.resetKey}
              blocks={editor.blocks}
              assets={editor.assets}
              incompleteIds={editor.incompleteIds}
              invalidAccordionIds={editor.invalidAccordionIds}
              changes={editor.changes}
              disabled={editor.pending}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onAdd={editor.addBlock}
              onAddColumnBlock={editor.addColumnBlock}
              onMove={editor.move}
              onReorder={editor.reorder}
              onRemove={editor.removeBlock}
              onDuplicate={(id) => {
                editor.duplicate(id);
                showNotice('Block duplicated');
              }}
              onRichTextChange={editor.updateRichText}
              onAttachAsset={(id: string, asset: Asset) => {
                editor.attachAsset(id, asset);
                showNotice(
                  asset.type === 'PPTX' ? 'File added' : `${getBlockLabel(asset.type)} added`,
                );
              }}
              onFieldChange={editor.setField}
              onAccordionTitleChange={editor.setAccordionTitle}
            />
          </section>
          <LessonEditorSidebar
            blocks={editor.blocks}
            assets={editor.assets}
            selectedId={selectedId}
            invalidAnchorIds={invalidAnchorIds}
            onSelect={setSelectedId}
          />
        </div>
      ) : (
        <div className="le-preview">
          <LessonContentView
            blocks={editor.blocks}
            assets={editor.assets}
            useAssetUrl={useAdminAssetUrl}
          />
        </div>
      )}

      <ConfirmDialog
        open={discardOpen}
        tone="danger"
        title="Discard unsaved changes?"
        description="Your unsaved title and lesson content changes will be lost."
        confirmLabel="Discard edits"
        pending={false}
        pendingLabel="Discarding…"
        onConfirm={() => {
          editor.discardChanges();
          setDiscardOpen(false);
        }}
        onCancel={() => {
          setDiscardOpen(false);
        }}
      />
      <ConfirmDialog
        open={reloadOpen}
        tone="danger"
        title="Discard unsaved changes?"
        description="Reloading replaces your unsaved title and lesson content with the latest saved version."
        confirmLabel="Discard and reload"
        onConfirm={() => {
          setReloadOpen(false);
          onReload();
        }}
        onCancel={() => {
          setReloadOpen(false);
        }}
      />
      {editor.lastRemoved && view === 'edit' && !editor.pending ? (
        <div role="status" className="le-toast">
          <span>{getBlockLabel(editor.lastRemoved.block.type)} block removed</span>
          {editor.undoBlocked ? (
            <span>The lesson is full, so it can’t be restored.</span>
          ) : (
            <button type="button" aria-label="Undo remove" onClick={editor.undoRemove}>
              Undo
            </button>
          )}
        </div>
      ) : (
        notice && (
          <div key={notice.id} role="status" className="le-toast">
            {notice.saved && <LessonIcon name="check" />}
            {notice.saved
              ? `${notice.message} · version ${String(editor.version)}`
              : notice.message}
          </div>
        )
      )}
      <UnsavedChangesGuard when={editor.hasChanges} onSave={save} />
    </div>
  );
}
