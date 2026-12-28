import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';

const toastMocks = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMocks }));

import { DeleteDialog } from './delete-dialog';

const onDelete = vi.fn<() => Promise<unknown>>();
const onDeleted = vi.fn();
const onClose = vi.fn();

function renderDialog() {
  render(
    <DeleteDialog
      open
      resource="Course"
      name="Robotics"
      description="Only an unused course can be deleted."
      inUseMessage="Archive it instead."
      onDelete={onDelete}
      onDeleted={onDeleted}
      onClose={onClose}
    />,
  );
}

const deleteButton = () => screen.getByRole('button', { name: 'Delete' });

beforeEach(() => {
  vi.resetAllMocks();
});

it('locks while deleting, then reports success and closes', async () => {
  const user = userEvent.setup();
  let finish: (value: unknown) => void = () => undefined;
  onDelete.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  renderDialog();

  await user.dblClick(deleteButton());
  // Still focusable, so a keyboard user can try again if it fails.
  expect(screen.getByRole('button', { name: 'Deleting…' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByRole('button', { name: 'Deleting…' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(onDelete).toHaveBeenCalledOnce();
  expect(onClose).not.toHaveBeenCalled();

  finish(null);
  await waitFor(() => {
    expect(onDeleted).toHaveBeenCalledOnce();
  });
  expect(onClose).toHaveBeenCalledOnce();
  expect(toastMocks.success).toHaveBeenCalledWith('Course deleted');
});

it('stays open and explains when the record is in use', async () => {
  const user = userEvent.setup();
  onDelete.mockRejectedValue(new ApiError(409, 'x', { code: 'RESOURCE_IN_USE' }));
  renderDialog();

  await user.click(deleteButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('Archive it instead.');
  expect(onClose).not.toHaveBeenCalled();
  expect(onDeleted).not.toHaveBeenCalled();
});

it('treats an already deleted record as done', async () => {
  const user = userEvent.setup();
  onDelete.mockRejectedValue(new ApiError(404, 'x', { code: 'NOT_FOUND' }));
  renderDialog();

  await user.click(deleteButton());

  await waitFor(() => {
    expect(onDeleted).toHaveBeenCalledOnce();
  });
  expect(onClose).toHaveBeenCalledOnce();
  expect(toastMocks.info).toHaveBeenCalledWith('Course was already deleted');
  expect(toastMocks.success).not.toHaveBeenCalled();
});

it('shows the support reference on a server error and allows a retry', async () => {
  const user = userEvent.setup();
  onDelete
    .mockRejectedValueOnce(
      new ApiError(500, 'x', { code: 'INTERNAL_ERROR', requestId: 'request-1' }),
    )
    .mockResolvedValueOnce(null);
  renderDialog();

  await user.click(deleteButton());
  expect(await screen.findByRole('alert')).toHaveTextContent('request-1');

  await user.click(deleteButton());
  await waitFor(() => {
    expect(onDeleted).toHaveBeenCalledOnce();
  });
});
