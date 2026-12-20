/**
 * Turns a validated `sort` key and `order` into a stable ORDER BY.
 * Clients only ever pick a key from an endpoint's allowlist; columns are never taken from input.
 */
import { Prisma } from '../../generated/prisma/client.js';

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export type SortOption<OrderBy> = {
  /** Used when the client sends no `order`. */
  defaultOrder: SortOrder;
  orderBy: (order: SortOrder) => OrderBy;
};

/** Prisma orderBy for the chosen key, with `id` last so equal values keep a stable page order. */
export function toOrderBy<Key extends string, OrderBy extends { id?: SortOrder }>(
  options: Record<Key, SortOption<OrderBy>>,
  key: Key,
  order: SortOrder | undefined,
): OrderBy[] {
  const option = options[key];
  const direction = order ?? option.defaultOrder;
  return [option.orderBy(direction), { id: direction } as OrderBy];
}

/** SQL keyword for a validated order, for raw-SQL lists. */
export function sqlOrder(order: SortOrder): Prisma.Sql {
  return order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
}
