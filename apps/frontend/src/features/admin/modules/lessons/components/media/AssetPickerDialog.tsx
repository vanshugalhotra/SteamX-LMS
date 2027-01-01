// Dialog to choose a file from the Asset Library for an image, video or PDF block.
import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
import { formatFileSize } from '@/lib/file-size';
import { useRef, useState } from 'react';
import { Check, ExternalLink, FolderOpen, RotateCw, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { getAssetPresentation } from '@/features/admin/assets/config/assets.config';
import type { Asset, AssetSort, AssetType } from '@/features/admin/assets/model/types';
import { useAssets } from '@/features/admin/assets/queries';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { NoAssetSelected, SelectedAssetDetails } from './SelectedAssetDetails';

const PAGE_SIZE = 24;
const SKELETON_ROWS = 7;
/** The colour the block has in the lesson builder. */
const TYPE_TILE: Record<AssetType, string> = {
  IMAGE: 'bg-coral-100 text-neutral-900',
  VIDEO: 'bg-magenta-100 text-neutral-900',
  PDF: 'bg-yellow-100 text-neutral-900',
  PPTX: 'bg-neutral-100 text-neutral-900',
};
/** The backend sorts each key in its natural direction. */
const SORT_OPTIONS: { value: AssetSort; label: string }[] = [
  { value: 'created', label: 'Newest first' },
  { value: 'title', label: 'Title (A to Z)' },
];

export function AssetPickerDialog({
  assetType,
  title,
  confirmLabel,
  onSelect,
  onClose,
}: {
  assetType: AssetType;
  title: string;
  confirmLabel: string;
  onSelect: (asset: Asset) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<AssetSort>('created');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Asset | null>(null);
  // The backend only accepts new references to ACTIVE assets with a READY file of this type.
  // The list reloads when the admin comes back from uploading in another tab.
  const assets = useAssets(
    {
      page,
      limit: PAGE_SIZE,
      type: assetType,
      status: 'ACTIVE',
      fileStatus: 'READY',
      search: useDebouncedValue(search.trim()),
      sort,
    },
    { refetchOnWindowFocus: 'always' },
  );

  const close = () => {
    dialogRef.current?.close();
  };

  const pick = (asset: Asset) => {
    onSelect(asset);
    close();
  };

  const items = assets.data?.items ?? [];
  const total = assets.data?.total ?? 0;
  const searching = search.trim() !== '';

  return (
    <Modal
      open
      dialogRef={dialogRef}
      size="xl"
      icon={getAssetPresentation(assetType, null).icon}
      iconClass={TYPE_TILE[assetType]}
      title={title}
      description="From your Asset Library. New uploads appear here once they finish processing."
      onClose={onClose}
      footer={
        <>
          <a
            href={PATHS.admin.assetUpload}
            target="_blank"
            rel="noopener noreferrer"
            className="mr-auto inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary hover:text-primary-dark hover:underline max-sm:basis-full"
          >
            <ExternalLink className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Upload a new file
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selected}
            onClick={() => {
              if (selected) pick(selected);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          label="Search by name"
          placeholder="Search by name"
          className="max-w-none min-w-48"
          value={search}
          maxLength={LIST_SEARCH_MAX_LENGTH}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
        <SortSelect
          options={SORT_OPTIONS}
          value={sort}
          onChange={(value) => {
            setSort(value);
            setPage(1);
          }}
        />
        <Button
          type="button"
          variant="secondary"
          className="w-11 px-0"
          aria-label="Refresh the list"
          title="Refresh the list"
          loading={assets.isFetching}
          onClick={() => void assets.refetch()}
        >
          {!assets.isFetching && <RotateCw aria-hidden="true" />}
        </Button>
      </div>

      {/* A fixed height, so the dialog does not jump while searching or selecting. */}
      <div className="mt-4 grid overflow-hidden rounded-lg border border-border lg:h-112 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <div ref={listRef} className="scrollbar-subtle overflow-y-auto max-lg:h-80 lg:flex-1">
            {assets.error && (
              <div className="p-4">
                <ErrorState error={assets.error} onRetry={() => void assets.refetch()} />
              </div>
            )}
            {assets.isPending && (
              <div role="status" aria-label="Loading files" className="space-y-3 p-4">
                {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <Skeleton key={index} className="h-10" />
                ))}
              </div>
            )}
            {assets.data && items.length === 0 && (
              <EmptyState
                compact
                icon={searching ? SearchX : FolderOpen}
                iconClass={searching ? 'bg-neutral-100 text-neutral-700' : undefined}
                title={searching ? `No files match “${search.trim()}”` : 'No files here yet'}
                description={
                  searching
                    ? 'Check the spelling, or try a shorter word.'
                    : 'Upload one in a new tab, then come back here.'
                }
              />
            )}
            {items.length > 0 && (
              <ul className="divide-y divide-border">
                {items.map((asset) => (
                  <li key={asset.id}>
                    <AssetRow
                      asset={asset}
                      selected={selected?.id === asset.id}
                      onSelect={() => {
                        setSelected(asset);
                      }}
                      onPick={() => {
                        pick(asset);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          {total > PAGE_SIZE && (
            <div className="border-t border-border px-4 pb-3">
              <Pagination
                page={page}
                limit={PAGE_SIZE}
                total={total}
                onPageChange={(next) => {
                  setPage(next);
                  listRef.current?.scrollTo({ top: 0 });
                }}
              />
            </div>
          )}
        </div>
        {selected ? (
          <SelectedAssetDetails key={selected.id} asset={selected} />
        ) : (
          <NoAssetSelected />
        )}
      </div>
    </Modal>
  );
}

function AssetRow({
  asset,
  selected,
  onSelect,
  onPick,
}: {
  asset: Asset;
  selected: boolean;
  onSelect: () => void;
  /** Double-click or Enter: use the file without going to the button below. */
  onPick: () => void;
}) {
  const { file } = asset;
  const { icon: Icon, label: format } = getAssetPresentation(asset.type, file?.mimeType);

  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors focus-visible:-outline-offset-2! motion-reduce:transition-none',
        selected ? 'bg-neutral-100' : 'hover:bg-neutral-50',
      )}
      onClick={onSelect}
      onDoubleClick={onPick}
      onKeyDown={(event) => {
        // Space still selects, as on any button.
        if (event.key !== 'Enter') return;
        event.preventDefault();
        onPick();
      }}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg',
          selected ? 'bg-secondary text-white' : TYPE_TILE[asset.type],
        )}
      >
        {selected ? (
          <Check className="size-4" strokeWidth={2.5} />
        ) : (
          <Icon className="size-4" strokeWidth={1.75} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-neutral-900">{asset.title}</span>
        <span className="block truncate text-xs text-neutral-600">{file?.originalFilename}</span>
      </span>
      <span className="shrink-0 text-right text-xs text-neutral-600 tabular-nums">
        <span className="block">{format}</span>
        <span className="block">{formatFileSize(file?.sizeBytes ?? null)}</span>
      </span>
    </button>
  );
}
