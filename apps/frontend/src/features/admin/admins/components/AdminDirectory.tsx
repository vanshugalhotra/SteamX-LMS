import { PATHS } from '@/lib/paths';
import { UserDirectory } from '../../users/components/UserDirectory';
import { ADMINS_PAGE_SIZE, ADMINS_SEARCH_MAX_LENGTH } from '../config/admins.config';

export function AdminDirectory({ currentId }: { currentId?: string }) {
  return (
    <UserDirectory
      role="admin"
      singular="admin"
      plural="admins"
      pageSize={ADMINS_PAGE_SIZE}
      searchMaxLength={ADMINS_SEARCH_MAX_LENGTH}
      editPath={PATHS.admin.adminEdit}
      currentId={currentId}
      rail
    />
  );
}
