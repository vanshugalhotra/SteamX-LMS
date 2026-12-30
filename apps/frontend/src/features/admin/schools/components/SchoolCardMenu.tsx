import { Pencil } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { PATHS, withParams } from '@/lib/paths';
import type { School } from '../model/types';

/** Shortcuts to the school's records. Each list opens filtered by this school. */
export function SchoolCardMenu({ school }: { school: School }) {
  const navigate = useNavigate();
  const openList = (path: string) => () => {
    void navigate(withParams(path, { schoolId: school.id }));
  };

  return (
    <ActionMenu
      label={`Actions for ${school.name}`}
      trigger="floating"
      actions={[
        {
          label: 'Edit school',
          icon: Pencil,
          onSelect: () => {
            void navigate(PATHS.admin.schoolEdit(school.id));
          },
        },
      ]}
      group={{
        title: 'Open for this school',
        actions: [
          { label: 'Classes', icon: 'classes', onSelect: openList(PATHS.admin.classSections) },
          { label: 'Teachers', icon: 'teachers', onSelect: openList(PATHS.admin.teachers) },
          { label: 'Students', icon: 'students', onSelect: openList(PATHS.admin.students) },
          { label: 'Deliveries', icon: 'deliveries', onSelect: openList(PATHS.admin.deliveries) },
          {
            label: 'Subscriptions',
            icon: 'subscriptions',
            onSelect: () => {
              void navigate(
                withParams(PATHS.admin.subscriptions, { schoolId: school.id, status: 'ALL' }),
              );
            },
          },
        ],
      }}
    />
  );
}
