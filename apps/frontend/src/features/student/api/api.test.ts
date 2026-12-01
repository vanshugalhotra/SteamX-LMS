import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchStudentDeliveryOutline, fetchStudentDeliveryProgress } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => {
  mockedApiFetch.mockReset();
  mockedApiFetch.mockResolvedValue({});
});

describe('student delivery learning APIs', () => {
  it('fetches the student-scoped delivery outline', async () => {
    await fetchStudentDeliveryOutline('delivery-1');

    expect(mockedApiFetch).toHaveBeenCalledWith('/learning/deliveries/delivery-1/outline');
  });

  it('fetches the student-scoped delivery progress', async () => {
    await fetchStudentDeliveryProgress('delivery-1');

    expect(mockedApiFetch).toHaveBeenCalledWith('/learning/deliveries/delivery-1/progress');
  });
});
