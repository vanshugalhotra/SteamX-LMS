import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { PATHS } from '@/lib/paths';

export function CourseFormLayout(props: {
  title: string;
  subtitle: string;
  tag?: string;
  children: ReactNode;
}) {
  return (
    <FormPageLayout {...props} bare backTo={PATHS.admin.courses} backLabel="Courses & Lessons" />
  );
}
