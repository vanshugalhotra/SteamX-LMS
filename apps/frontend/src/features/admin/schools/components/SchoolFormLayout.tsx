import type { ReactNode } from 'react';
import { PATHS } from '@/lib/paths';
import { FormPageLayout } from '@/components/form/FormPageLayout';

export function SchoolFormLayout({
  ...props
}: {
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'warning';
  children: ReactNode;
}) {
  return (
    <FormPageLayout
      {...props}
      compactHeader
      className="max-w-7xl space-y-3"
      contentClassName="border-0 bg-transparent p-0"
      backTo={PATHS.admin.schools}
      backLabel="Schools"
    />
  );
}
