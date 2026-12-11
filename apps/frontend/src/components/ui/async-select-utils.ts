import type { AsyncOption, AsyncSearchResult } from './async-select';

export function staticOptionSearch(options: AsyncOption[], search: string): AsyncSearchResult {
  const query = search.trim().toLowerCase();
  return {
    options: query
      ? options.filter((option) => option.label.toLowerCase().includes(query))
      : options,
    isPending: false,
    isError: false,
  };
}
