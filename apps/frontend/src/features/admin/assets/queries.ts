import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import {
  completeAssetFileUpload,
  createAsset,
  deleteAsset,
  fetchAsset,
  fetchAssets,
  requestAssetFileUpload,
  updateAsset,
  updateAssetStatus,
} from './api/api';
import { fetchAssetAccess } from '@/features/lesson-content/api';
import { isAssetProcessing } from './model/asset-rules';
import type {
  AssetListParams,
  AssetStatus,
  CreateAssetPayload,
  RequestAssetFileUploadPayload,
  UpdateAssetPayload,
} from './model/types';

export const PROCESSING_REFRESH_MS = 15_000;

export const assetKeys = {
  all: ['assets'] as const,
  list: (params: AssetListParams) => [...assetKeys.all, 'list', params] as const,
  detail: (id: string) => [...assetKeys.all, 'detail', id] as const,
  access: (id: string) => [...assetKeys.all, 'access', id] as const,
};

export function assetsQueryOptions(params: AssetListParams) {
  return queryOptions({
    queryKey: assetKeys.list(params),
    queryFn: () => fetchAssets(params),
    placeholderData: keepPreviousData,
  });
}

export function useAssets(
  params: AssetListParams,
  options: {
    refetchOnWindowFocus?: 'always';
    enabled?: boolean;
    refetchInterval?: (query: { state: { dataUpdatedAt: number } }) => number | false;
  } = {},
) {
  return useQuery({
    ...assetsQueryOptions(params),
    refetchInterval: ({ state }) =>
      state.data?.items.some(isAssetProcessing) ? PROCESSING_REFRESH_MS : false,
    ...options,
  });
}

/** An active asset with this title, ignoring case. */
export function useSameTitleAsset(title: string) {
  const { data } = useQuery({
    ...assetsQueryOptions({
      page: 1,
      limit: 20,
      search: title.slice(0, LIST_SEARCH_MAX_LENGTH),
    }),
    placeholderData: undefined,
    enabled: title !== '',
  });
  return data?.items.find((asset) => asset.title.toLowerCase() === title.toLowerCase());
}

export function useAsset(id: string) {
  return useQuery({
    queryKey: assetKeys.detail(id),
    queryFn: () => fetchAsset(id),
    enabled: id !== '',
    refetchInterval: ({ state }) =>
      state.data && isAssetProcessing(state.data) ? PROCESSING_REFRESH_MS : false,
  });
}

/** Pass the live file id where it is known, so a replaced file gets a new link. */
export function useAssetAccess(id: string, fileId?: string) {
  return useQuery({
    queryKey: [...assetKeys.access(id), fileId],
    queryFn: () => fetchAssetAccess(id),
    enabled: id !== '',
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

function useInvalidateAssets() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: assetKeys.all });
}

export function useCreateAsset() {
  const invalidate = useInvalidateAssets();
  return useMutation({
    mutationFn: (payload: CreateAssetPayload) => createAsset(payload),
    onSuccess: invalidate,
  });
}

export function useRequestAssetFileUpload() {
  const invalidate = useInvalidateAssets();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RequestAssetFileUploadPayload }) =>
      requestAssetFileUpload(id, body),
    onSuccess: invalidate,
  });
}

export function useCompleteAssetFileUpload() {
  const invalidate = useInvalidateAssets();
  return useMutation({
    mutationFn: ({ id, fileId }: { id: string; fileId: string }) =>
      completeAssetFileUpload(id, fileId),
    onSuccess: invalidate,
  });
}

export function useUpdateAsset() {
  const invalidate = useInvalidateAssets();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateAssetPayload }) => updateAsset(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useUpdateAssetStatus() {
  const invalidate = useInvalidateAssets();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: AssetStatus }) =>
      updateAssetStatus(id, status),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useDeleteAsset() {
  const invalidate = useInvalidateAssets();
  // A refused delete means the page is out of date, e.g. a lesson started using the asset.
  return useMutation({ mutationFn: deleteAsset, onSettled: invalidate });
}
