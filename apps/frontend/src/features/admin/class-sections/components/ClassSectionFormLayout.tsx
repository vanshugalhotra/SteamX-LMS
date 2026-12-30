import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { PATHS } from '@/lib/paths';

export function ClassSectionFormLayout(props: {
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'neutral';
  children: ReactNode;
}) {
  return (
    <FormPageLayout {...props} bare backTo={PATHS.admin.classSections} backLabel="Class sections" />
  );
}
