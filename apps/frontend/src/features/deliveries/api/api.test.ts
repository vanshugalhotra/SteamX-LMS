import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchEnrollableClass, fetchEnrollableStudents, fetchStudentProgressList } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => mockedApiFetch.mockReset());

describe('fetchEnrollableStudents', () => {
  it('omits an empty search', async () => {
    await fetchEnrollableStudents({ deliveryId: 'd1', page: 1, limit: 20, q: '' });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/d1/enrollable-students?page=1&limit=20',
    );
  });

  it('sends the search as q', async () => {
    await fetchEnrollableStudents({ deliveryId: 'd1', page: 1, limit: 20, q: 'sam' });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/d1/enrollable-students?page=1&limit=20&q=sam',
    );
  });
});

describe('fetchStudentProgressList', () => {
  it('sends search and sort', async () => {
    await fetchStudentProgressList({
      deliveryId: 'd1',
      page: 1,
      limit: 20,
      q: 'sam',
      sort: 'completion',
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/d1/progress/students?page=1&limit=20&q=sam&sort=completion',
    );
  });
});

describe('fetchEnrollableClass', () => {
  const students = (count: number) => Array.from({ length: count }, (_, id) => ({ id }));

  it('loads every page of the class', async () => {
    mockedApiFetch
      .mockResolvedValueOnce({ items: students(100), total: 130 })
      .mockResolvedValueOnce({ items: students(30), total: 130 });

    expect(await fetchEnrollableClass('d1', 'c1')).toHaveLength(130);
    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      '/deliveries/d1/enrollable-students?page=2&limit=100&classSectionId=c1',
    );
  });

  it('stops at what one enroll request accepts', async () => {
    mockedApiFetch.mockResolvedValue({ items: students(100), total: 900 });

    expect(await fetchEnrollableClass('d1', 'c1')).toHaveLength(500);
    expect(mockedApiFetch).toHaveBeenCalledTimes(5);
  });
});
