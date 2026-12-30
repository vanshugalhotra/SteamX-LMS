import type { ReactNode } from 'react';
import { PATHS } from '@/lib/paths';
import { FormPageLayout } from '@/components/form/FormPageLayout';

export function SchoolFormLayout({
  ...props
}: {
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'neutral';
  children: ReactNode;
}) {
  return <FormPageLayout {...props} bare backTo={PATHS.admin.schools} backLabel="Schools" />;
}
