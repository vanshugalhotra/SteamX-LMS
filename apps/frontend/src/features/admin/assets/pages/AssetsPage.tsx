import { Images } from 'lucide-react';
import { CardList } from '@/components/list/CardList';
import { FilterBar } from '@/components/list/FilterBar';
import { FilterSelect } from '@/components/list/FilterSelect';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Button } from '@/components/ui/button';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { AssetCard } from '../components/AssetCard';
import { AssetCardMenu } from '../components/AssetCardMenu';
import {
  ASSET_FILE_STATUS_FILTERS,
  ASSET_SORT_OPTIONS,
  ASSET_STATUS_FILTERS,
  ASSET_TYPE_FILTERS,
  ASSETS_PAGE_SIZE,
  ASSETS_SEARCH_MAX_LENGTH,
  type AssetFileStatusFilter,
} from '../config/assets.config';
import type { AssetListParams } from '../model/types';
import { PROCESSING_REFRESH_MS, useAssets } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'Replacing a file changes it in every lesson and every school. Keep your own copy of the old file.',
  'Archiving a file doesn’t remove it from lessons. It only stops new use.',
  'Videos can take up to 2 hours to process.',
];

/**
 * Adds totals to the file status tabs. They follow the other filters but not the search text. An
 * asset with a live file and a failed replacement counts under both Ready and Failed.
 */
function useFileStatusTabs(scope: Pick<AssetListParams, 'type' | 'status'>) {
  const params = { ...scope, page: 1, limit: 1 };
  const processing = useAssets({ ...params, fileStatus: 'PROCESSING' });
  // A finished file moves to another tab, so the other counts refresh once more after the last one.
  const options = {
    refetchInterval: ({ state }: { state: { dataUpdatedAt: number } }) =>
      (processing.data?.total ?? 0) > 0 || processing.dataUpdatedAt > state.dataUpdatedAt
        ? PROCESSING_REFRESH_MS
        : false,
  };
  const totals: Record<AssetFileStatusFilter, number | undefined> = {
    ALL: useAssets(params, options).data?.total,
    READY: useAssets({ ...params, fileStatus: 'READY' }, options).data?.total,
    PROCESSING: processing.data?.total,
    UPLOADING: useAssets({ ...params, fileStatus: 'UPLOADING' }, options).data?.total,
    FAILED: useAssets({ ...params, fileStatus: 'FAILED' }, options).data?.total,
  };
  return ASSET_FILE_STATUS_FILTERS.map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function AssetsPage() {
  usePageTitle('Asset Library');
  const list = useUrlListParams();
  const returnState = useReturnState();
  const [status, setStatus] = list.option('status', ASSET_STATUS_FILTERS);
  const [typeFilter, setType] = list.option('type', ASSET_TYPE_FILTERS);
  const [fileStatus, setFileStatus] = list.option('fileStatus', ASSET_FILE_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', ASSET_SORT_OPTIONS);
  const type = typeFilter === 'ALL' ? undefined : typeFilter;
  const tabs = useFileStatusTabs({ type, status });
  const filters = {
    search: list.q,
    type,
    fileStatus: fileStatus === 'ALL' ? undefined : fileStatus,
  };
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useAssets({
    ...filters,
    page: list.page,
    limit: ASSETS_PAGE_SIZE,
    status,
    sort,
  });
  // A search that finds nothing active may still match an archived asset.
  const archived = useAssets(
    { ...filters, page: 1, limit: 1, status: 'ARCHIVED' },
    { enabled: status === 'ACTIVE' && list.q !== '' && data?.total === 0 && !isPlaceholderData },
  );
  const archivedMatches =
    status === 'ACTIVE' && list.q !== '' && !archived.isPlaceholderData
      ? (archived.data?.total ?? 0)
      : 0;

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Asset Library"
        description="Images, PDFs and videos used across courses. Only Ready assets can be added to lessons."
        add={{ label: 'Upload asset', to: PATHS.admin.assetUpload }}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={tabs}
            filter={fileStatus}
            onFilterChange={setFileStatus}
            filterLabel="Filter by file status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by asset title"
          label="Search assets by title"
          maxLength={ASSETS_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <FilterSelect
          label="Filter by type"
          options={ASSET_TYPE_FILTERS}
          value={typeFilter}
          onChange={setType}
        />
        <FilterSelect
          label="Show active or archived assets"
          options={ASSET_STATUS_FILTERS}
          value={status}
          onChange={setStatus}
        />
        <SortSelect options={ASSET_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults
        label="Assets"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        <CardList
          rows={data?.items}
          toCard={(asset) => ({
            id: asset.id,
            to: PATHS.admin.assetView(asset.id),
            state: returnState,
            content: <AssetCard asset={asset} />,
            menu: <AssetCardMenu asset={asset} />,
          })}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          empty={
            <>
              <ListEmptyState
                icon={Images}
                plural="assets"
                description="Upload images, PDFs and videos here, then add them to lessons."
                add={{ label: 'Upload first asset', to: PATHS.admin.assetUpload }}
                hasFilters={
                  list.q !== '' ||
                  typeFilter !== 'ALL' ||
                  fileStatus !== 'ALL' ||
                  status !== 'ACTIVE'
                }
                onClearFilters={list.clear}
              />
              {archivedMatches > 0 && (
                <div className="mt-3 text-center">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setStatus('ARCHIVED');
                    }}
                  >
                    {plural(archivedMatches, 'match', 'matches')} in Archived
                  </Button>
                </div>
              )}
            </>
          }
          error={error}
          loadingLabel="Loading assets"
          skeletonClass="h-80"
        />
      </ListResults>
    </div>
  );
}
