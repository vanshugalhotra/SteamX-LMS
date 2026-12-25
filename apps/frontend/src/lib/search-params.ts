/**
 * Query string for list endpoints: `page` and `limit` first, then each filter in the
 * order given. A filter is skipped when its value is empty, undefined or null.
 */
export function buildListSearchParams(
  page: number,
  limit: number,
  filters: Record<string, string | null | undefined> = {},
) {
  const search = new URLSearchParams({ page: String(page), limit: String(limit) });
  for (const [key, value] of Object.entries(filters)) {
    if (value) search.set(key, value);
  }
  return search;
}
