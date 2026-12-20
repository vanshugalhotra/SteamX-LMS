import { describe, expect, it } from 'vitest';
import { sqlOrder, toOrderBy, type SortOption } from './sort.js';

type OrderBy = { id?: 'asc' | 'desc'; name?: 'asc' | 'desc'; createdAt?: 'asc' | 'desc' };

const OPTIONS: Record<'name' | 'created', SortOption<OrderBy>> = {
  name: { defaultOrder: 'asc', orderBy: (order) => ({ name: order }) },
  created: { defaultOrder: 'desc', orderBy: (order) => ({ createdAt: order }) },
};

describe('list sort', () => {
  it("uses the key's default order and ends with an id tiebreak", () => {
    expect(toOrderBy(OPTIONS, 'created', undefined)).toEqual([
      { createdAt: 'desc' },
      { id: 'desc' },
    ]);
  });

  it('applies an explicit order to the key and the tiebreak', () => {
    expect(toOrderBy(OPTIONS, 'name', 'desc')).toEqual([{ name: 'desc' }, { id: 'desc' }]);
  });

  it('maps orders to fixed SQL keywords', () => {
    expect(sqlOrder('asc').sql).toBe('ASC');
    expect(sqlOrder('desc').sql).toBe('DESC');
  });
});
