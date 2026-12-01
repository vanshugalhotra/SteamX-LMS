import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  completeStudentLesson,
  fetchStudentDeliveryOutline,
  fetchStudentDeliveryProgress,
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
} from './api';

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

  it('completes a lesson through the student delivery endpoint', async () => {
    await completeStudentLesson('delivery-1', 'lesson-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/completion',
      { method: 'PUT' },
    );
  });

  it('fetches lesson content through the student delivery endpoint', async () => {
    await fetchStudentLessonContent('delivery-1', 'lesson-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/content',
    );
  });

  it('fetches lesson asset URLs through the student-scoped access endpoint', async () => {
    await fetchStudentLessonAssetAccess('delivery-1', 'lesson-1', 'asset-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/assets/asset-1/access',
    );
  });
});
