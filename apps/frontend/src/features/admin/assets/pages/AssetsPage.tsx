import { Plus } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { AssetGrid } from '../components/AssetGrid';
import {
  ASSET_SORT_OPTIONS,
  ASSET_STATUS_FILTERS,
  ASSET_TYPE_FILTERS,
  ASSETS_PAGE_SIZE,
  ASSETS_SEARCH_MAX_LENGTH,
} from '../config/assets.config';
import { useAssets } from '../queries';

export function AssetsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', ASSET_STATUS_FILTERS);
  const [type, setType] = list.option('type', ASSET_TYPE_FILTERS);
  const [sort, setSort] = list.option('sort', ASSET_SORT_OPTIONS);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useAssets({
    page: list.page,
    limit: ASSETS_PAGE_SIZE,
    search: list.q,
    status,
    type: type === 'ALL' ? undefined : type,
    sort,
  });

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
          <h1 className="text-2xl font-semibold">Asset Library</h1>
          <p className="mt-1 text-xs">
            Images, PDFs and videos used across courses. Only Ready assets can be added to lessons.
          </p>
        </div>
        <div className="relative mt-5 flex flex-wrap items-end justify-between gap-4">
          <dl>
            {/* TODO: Replace the filtered list total with library-wide status counts when the API supports them. */}
            <dt className="text-[11px] font-medium">Total</dt>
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

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by asset title"
          label="Search assets by title"
          maxLength={ASSETS_SEARCH_MAX_LENGTH}
          className="min-w-60"
          iconPosition="start"
        />
        {/* TODO: Add fileStatus filters: Ready, Uploaded, Uploading, Processing, and Failed. */}
        <ListToolbar
          filters={ASSET_TYPE_FILTERS}
          filter={type}
          onFilterChange={setType}
          filterLabel="Filter by asset type"
          variant="chips"
        />
        <ListToolbar
          variant="segmented"
          filters={ASSET_STATUS_FILTERS}
          filter={status}
          onFilterChange={setStatus}
          filterLabel="Filter by asset status (All statuses is not available)"
        />
        <SortSelect options={ASSET_SORT_OPTIONS} value={sort} onChange={setSort} />
      </div>

      <AssetGrid
        data={data}
        isPending={isPending}
        isError={isError}
        error={error}
        isRefreshing={isPlaceholderData}
        emptyState={
          <ListEmptyState
            plural="assets"
            description="Upload images, PDFs and videos here, then add them to lessons."
            add={{ label: 'Upload first asset', to: PATHS.admin.assetUpload }}
            hasFilters={list.q !== '' || type !== 'ALL' || status !== 'ACTIVE'}
            onClearFilters={list.clear}
          />
        }
        onRetry={() => void refetch()}
        onPageChange={list.setPage}
      />
    </div>
  );
}
