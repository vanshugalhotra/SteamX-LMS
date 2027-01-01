import { UserRound } from 'lucide-react';
import { AsyncSelect, type AsyncSearchResult } from '@/components/ui/async-select';
import { useStaffSearch } from '@/features/admin/users/queries';
import { ROLE_FILTERS } from '../config/audit-logs.config';
import type { AuditActorRole } from '../model/types';
import { useAuditLogs } from '../queries';

const [ANYONE, ...ROLES] = ROLE_FILTERS;

interface ChangedByFilterProps {
  role: AuditActorRole | 'ALL';
  actorId: string;
  /** Sets a role or a person, never both. An empty object means anyone. */
  onChange: (next: { role?: AuditActorRole; actorId?: string }) => void;
}

/** Who made the change: all admins, all teachers or one person, in one searchable list. */
export function ChangedByFilter({ role, actorId, onChange }: ChangedByFilterProps) {
  // The name comes from their latest entry, because the account may have been deleted since.
  const latest = useAuditLogs({ page: 1, limit: 1, q: '', actorId }, { enabled: actorId !== '' });
  const actor = latest.data?.items.find((entry) => entry.actor.id === actorId)?.actor;
  const roleLabel = ROLES.find((option) => option.value === role)?.label;

  return (
    <AsyncSelect
      aria-label="Filter by who made the change"
      icon={UserRound}
      value={actorId || (role === 'ALL' ? '' : role)}
      onChange={(value) => {
        if (value === 'admin' || value === 'teacher') onChange({ role: value });
        else onChange(value ? { actorId: value } : {});
      }}
      useSearch={useChangedBySearch}
      initialLabel={actorId ? (actor?.name ?? 'One person') : roleLabel}
      placeholder={ANYONE.label}
      emptyText="No admin or teacher found."
    />
  );
}

/** Only the roles at first, then also the people who match the typed text. */
function useChangedBySearch(search: string): AsyncSearchResult {
  const people = useStaffSearch(search);
  const text = search.trim().toLowerCase();
  const roles = ROLES.filter(({ label }) => label.toLowerCase().includes(text));
  return {
    ...people,
    options: [...roles, ...people.options],
    total: (people.total ?? 0) + roles.length,
    hint: text === '' ? 'Type a name to find one person' : undefined,
  };
}
