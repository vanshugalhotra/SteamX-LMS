import { Fragment, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getErrorKind } from '@/lib/api-errors';
import { USER_ROLES } from '../model/roles';
import type { User, UserRoleKey } from '../model/types';
import { useUser } from '../queries';
import { UserFormLayout } from './UserFormLayout';
import { usePageTitle } from '@/lib/use-page-title';

interface UserEditPageProps {
  role: UserRoleKey;
  /** The form of this role, once the user is loaded. */
  children: (user: User, backToList: () => void) => ReactNode;
}

/** Edit page of one admin, teacher or student: loads the user from the URL and handles failures. */
export function UserEditPage({ role, children }: UserEditPageProps) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: user, isPending, error, refetch } = useUser(id);
  const { label, plural, userType, listPath } = USER_ROLES[role];
  const noun = label.toLowerCase();

  // The id of another kind of user must not open this form.
  const wrongType = user !== undefined && user.userType !== userType;
  usePageTitle(user && !wrongType ? `Edit ${user.name}` : `Edit ${noun}`, plural);

  // A failed background refetch keeps the form, with whatever is typed or shown in it.
  const failed = wrongType || !user || getErrorKind(error) === 'not-found';

  let content;
  if (isPending) {
    content = (
      <div
        className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
        role="status"
        aria-label={`Loading ${noun}`}
      />
    );
  } else if (failed) {
    content = (
      <RecordError
        resource={label}
        error={error}
        backTo={listPath}
        backLabel={`Back to ${plural.toLowerCase()}`}
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      // Another user's id in the URL starts a fresh form.
      <Fragment key={user.id}>
        {children(user, () => {
          void navigate(listPath, { replace: true });
        })}
      </Fragment>
    );
  }

  return (
    <UserFormLayout
      role={role}
      title={`Edit ${noun}`}
      subtitle={`Update the ${noun}'s details and account status.`}
      tag={user?.steamxId}
      tagVariant="neutral"
    >
      {content}
    </UserFormLayout>
  );
}
