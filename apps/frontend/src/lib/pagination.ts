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
