import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { USER_ROLES } from '../model/roles';
import type { UserRoleKey } from '../model/types';

interface UserFormLayoutProps {
  role: UserRoleKey;
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'neutral';
  children: ReactNode;
}

/** Page frame of the add and edit pages for admins, teachers and students. */
export function UserFormLayout({ role, ...page }: UserFormLayoutProps) {
  const { listPath, plural } = USER_ROLES[role];
  return <FormPageLayout {...page} bare backTo={listPath} backLabel={plural} />;
}
