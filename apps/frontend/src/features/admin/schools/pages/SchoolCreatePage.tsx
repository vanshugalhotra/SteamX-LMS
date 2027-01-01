import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { SchoolCreatedPanel } from '../components/SchoolCreatedPanel';
import { SchoolForm } from '../components/SchoolForm';
import { SchoolFormLayout } from '../components/SchoolFormLayout';
import type { School } from '../model/types';
import { usePageTitle } from '@/lib/use-page-title';

export function SchoolCreatePage() {
  usePageTitle('Add school', 'Schools');
  const navigate = useNavigate();
  const [created, setCreated] = useState<School | null>(null);

  return (
    <SchoolFormLayout
      title="Add new school"
      subtitle="Register a new school on the platform."
      tag="New"
    >
      {created ? (
        <SchoolCreatedPanel school={created} />
      ) : (
        <SchoolForm
          onDone={setCreated}
          onCancel={() => {
            void navigate(PATHS.admin.schools, { replace: true });
          }}
        />
      )}
    </SchoolFormLayout>
  );
}
