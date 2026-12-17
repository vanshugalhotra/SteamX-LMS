import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { teacherAssignmentKeys } from './queries';
import { useCreateDeliveryAssignmentFromTemplate } from './queries';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

function CopyButton() {
  const copy = useCreateDeliveryAssignmentFromTemplate();
  return (
    <button
      type="button"
      onClick={() =>
        void copy.mutateAsync({
          deliveryId: 'delivery-1',
          payload: { templateId: 'template-1' },
        })
      }
    >
      Copy
    </button>
  );
}

describe('useCreateDeliveryAssignmentFromTemplate', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ id: 'assignment-1' });
  });

  it('invalidates assignment and delivery queries after a successful copy', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    render(
      <QueryClientProvider client={queryClient}>
        <CopyButton />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: teacherAssignmentKeys.all,
      });
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ['deliveries', 'detail', 'delivery-1'],
      });
    });
    expect(apiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments/from-template', {
      method: 'POST',
      body: JSON.stringify({ templateId: 'template-1' }),
    });
    queryClient.clear();
  });
});
