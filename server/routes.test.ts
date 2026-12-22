import { describe, expect, it } from 'vitest';
import { CaseListQuery } from './routes';

describe('case list pagination query', () => {
  it('uses backwards-compatible filters with a bounded first page by default', () => {
    expect(CaseListQuery.parse({})).toEqual({
      queue: 'all',
      category: 'all',
      page: 1,
      pageSize: 25,
    });
  });

  it('parses queue, search, category, and pagination parameters', () => {
    expect(
      CaseListQuery.parse({
        queue: 'open',
        search: '  maria  ',
        category: 'caregiver_child',
        page: '3',
        pageSize: '50',
      }),
    ).toEqual({
      queue: 'open',
      search: 'maria',
      category: 'caregiver_child',
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    { page: '0' },
    { page: '1.5' },
    { pageSize: '0' },
    { pageSize: '101' },
    { queue: 'unknown' },
    { category: 'unknown' },
    { status: 'unknown' },
  ])('rejects invalid query %j', (query) => {
    expect(CaseListQuery.safeParse(query).success).toBe(false);
  });
});
