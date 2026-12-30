import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { initializeStudentSubmissionUpload } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => {
  mockedApiFetch.mockReset();
  mockedApiFetch.mockResolvedValue({});
});

describe('student delivery learning APIs', () => {
  it('initializes a direct student submission upload', async () => {
    await initializeStudentSubmissionUpload('delivery-1', 'assignment-1', 'item-1', {
      filename: 'work.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 123,
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/assignments/assignment-1/items/item-1/submission-files',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: 'work.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 123,
        }),
      },
    );
  });
});
