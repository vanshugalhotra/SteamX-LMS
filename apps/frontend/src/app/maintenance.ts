/** Maintenance seen by a tab that was already open. New visits get the page in infra/lib/edge/maintenance.html. */
import { useSyncExternalStore } from 'react';
import { fetchSession } from '@/features/auth/api/api';
import { ApiError } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { router } from './router';

export interface MaintenanceNotice {
  /** Null when no timer was set. */
  timer: {
    /** The planned end, for showing as a clock time. */
    endsAt: number;
    /** The same moment on this computer's clock, which may be wrong; the countdown uses this one. */
    localEnd: number;
  } | null;
}

let notice: MaintenanceNotice | null = null;
const listeners = new Set<() => void>();

function setNotice(next: MaintenanceNotice | null) {
  notice = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMaintenanceNotice() {
  return useSyncExternalStore(subscribe, () => notice);
}

/** `details` is the MAINTENANCE error's { endsAt, remainingSeconds }. */
export function showMaintenance(details: unknown) {
  const { endsAt, remainingSeconds } = (details ?? {}) as {
    endsAt?: unknown;
    remainingSeconds?: unknown;
  };
  setNotice({
    timer:
      typeof endsAt === 'number' && typeof remainingSeconds === 'number'
        ? { endsAt, localEnd: Date.now() + remainingSeconds * 1000 }
        : null,
  });
}

/**
 * Asks the API whether maintenance is over and, if so, closes the message and reloads what failed.
 * The page stays mounted, so anything typed on it is kept.
 */
export async function checkMaintenance() {
  try {
    await fetchSession();
  } catch (error) {
    // Still in maintenance (the API handler has refreshed the timer), offline, or the API is not up yet.
    const answered = error instanceof ApiError && error.status > 0 && error.status < 500;
    if (!answered) return;
  }
  setNotice(null);
  void queryClient.refetchQueries({
    type: 'active',
    predicate: (query) => query.state.status === 'error',
  });
  if (router.state.errors) void router.revalidate();
}
