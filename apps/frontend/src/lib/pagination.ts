export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface PageChangeOptions {
  /** Replace the history entry instead of adding one. */
  replace?: boolean;
}

/** Reads every page of a list, one at a time. */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
  pageSize?: number,
) {
  const firstPage = await fetchPage(1);
  const items = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / (pageSize ?? firstPage.limit));
  for (let page = 2; page <= pageCount; page += 1) {
    items.push(...(await fetchPage(page)).items);
  }
  return items;
}
