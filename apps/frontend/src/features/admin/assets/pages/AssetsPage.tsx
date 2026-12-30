import { PageTips } from '@/components/ui/page-tips';
import { Images, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FilterBar } from '@/components/list/FilterBar';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { AssetGrid } from '../components/AssetGrid';
import {
  ASSET_FILE_STATUS_FILTERS,
  ASSET_SORT_OPTIONS,
  ASSET_STATUS_FILTERS,
  ASSET_TYPE_FILTERS,
  ASSETS_PAGE_SIZE,
  ASSETS_SEARCH_MAX_LENGTH,
} from '../config/assets.config';
import { useAssets } from '../queries';

const TIPS = [
  'Replacing a file changes it in every lesson and every school. Keep your own copy of the old file.',
  'Archiving a file doesn’t remove it from lessons. It only stops new use.',
  'PowerPoint is not supported. Save it as a PDF.',
  'Videos can take up to 2 hours to process.',
];

export function AssetsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', ASSET_STATUS_FILTERS);
  const [type, setType] = list.option('type', ASSET_TYPE_FILTERS);
  const [fileStatus, setFileStatus] = list.option('fileStatus', ASSET_FILE_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', ASSET_SORT_OPTIONS);
  const filters = {
    search: list.q,
    type: type === 'ALL' ? undefined : type,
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
      <section className="relative flex min-h-48 flex-col justify-between overflow-hidden rounded-3xl bg-teal-500 p-6 text-gray-900 lg:p-8">
        <span
          aria-hidden="true"
          className="absolute -right-10 -top-12 size-48 rounded-full bg-coral-500"
        />
        <span
          aria-hidden="true"
          className="absolute right-28 top-14 hidden size-24 rounded-full bg-yellow-500 sm:block"
        />
        <div className="relative max-w-2xl self-start">
          <div className="flex items-center gap-1">
            <h1 className="text-2xl font-semibold">Asset Library</h1>
            <PageTips tips={TIPS} />
          </div>
          <p className="mt-1 text-xs">
            Images, PDFs and videos used across courses. Only Ready assets can be added to lessons.
          </p>
        </div>
        <div className="relative mt-5 flex flex-wrap items-end justify-between gap-4">
          <dl>
            <dt className="text-[11px] font-medium">Matching assets</dt>
            <dd className="mt-1 text-2xl leading-none font-semibold" aria-live="polite">
              {data?.total.toLocaleString() ?? '—'}
            </dd>
          </dl>
          <ButtonLink
            to={PATHS.admin.assetUpload}
            className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            Upload asset
          </ButtonLink>
        </div>
      </section>

      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={ASSET_STATUS_FILTERS}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by asset status (All statuses is not available)"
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
        <ListToolbar
          filters={ASSET_TYPE_FILTERS}
          filter={type}
          onFilterChange={setType}
          filterLabel="Filter by asset type"
          variant="chips"
        />
        <ListToolbar
          filters={ASSET_FILE_STATUS_FILTERS.filter(({ value }) => value === 'FAILED')}
          filter={fileStatus}
          onFilterChange={(value) => {
            setFileStatus(fileStatus === value ? 'ALL' : value);
          }}
          filterLabel="Show only failed files"
          variant="chips"
        />
        <SortSelect options={ASSET_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <AssetGrid
        data={data}
        isPending={isPending}
        // A failed background refresh keeps the assets already on screen.
        isError={isError && !data}
        error={error}
        isRefreshing={isPlaceholderData}
        emptyState={
          <>
            <ListEmptyState
              icon={Images}
              plural="assets"
              description="Upload images, PDFs and videos here, then add them to lessons."
              add={{ label: 'Upload first asset', to: PATHS.admin.assetUpload }}
              hasFilters={
                list.q !== '' || type !== 'ALL' || fileStatus !== 'ALL' || status !== 'ACTIVE'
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
        onRetry={() => void refetch()}
        onPageChange={list.setPage}
      />
    </div>
  );
}
