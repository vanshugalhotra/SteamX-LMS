import {
  BookOpenCheck,
  CalendarRange,
  GraduationCap,
  Layers,
  Pencil,
  UserRound,
} from 'lucide-react';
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
    <div className="rounded-lg bg-white">
      <ActionMenu
        label={`Actions for ${school.name}`}
        actions={[
          {
            label: 'Edit',
            icon: Pencil,
            onSelect: () => {
              void navigate(PATHS.admin.schoolEdit(school.id));
            },
          },
          { label: 'Classes', icon: Layers, onSelect: openList(PATHS.admin.classSections) },
          { label: 'Teachers', icon: UserRound, onSelect: openList(PATHS.admin.teachers) },
          { label: 'Students', icon: GraduationCap, onSelect: openList(PATHS.admin.students) },
          { label: 'Deliveries', icon: BookOpenCheck, onSelect: openList(PATHS.admin.deliveries) },
          {
            label: 'Subscriptions',
            icon: CalendarRange,
            onSelect: () => {
              void navigate(
                withParams(PATHS.admin.subscriptions, { schoolId: school.id, status: 'ALL' }),
              );
            },
          },
        ]}
      />
    </div>
  );
}
