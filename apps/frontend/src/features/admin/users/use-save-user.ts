import type { UpdateUserPayload, User, UserStatus } from './model/types';
import { useUpdateUser, useUpdateUserStatus } from './queries';

/** Saves an edited user: the details first, then the status, which has its own route. */
export function useSaveUser() {
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();

  /**
   * Rejects when nothing was saved. When only the status was refused, the details are already
   * saved, so it resolves with `statusError` instead.
   */
  const saveUser = async (
    user: User,
    body: UpdateUserPayload,
    status: UserStatus,
  ): Promise<{ statusError?: unknown }> => {
    await update.mutateAsync({ id: user.id, body });
    if (status === user.status) return {};
    try {
      await updateStatus.mutateAsync({ id: user.id, status });
      return {};
    } catch (statusError) {
      return { statusError };
    }
  };

  return { saveUser, isSaving: update.isPending || updateStatus.isPending };
}
