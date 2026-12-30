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
  return (
    <FormPageLayout
      {...props}
      className="max-w-7xl space-y-5"
      contentClassName="border-0 bg-transparent p-0 sm:p-0"
      backTo={PATHS.admin.schools}
      backLabel="Schools"
    />
  );
}
