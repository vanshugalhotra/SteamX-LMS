import {
  BookOpen,
  ClipboardList,
  CreditCard,
  FileImage,
  GraduationCap,
  LayoutGrid,
  Lock,
  Plus,
  School,
  ShieldCheck,
  User,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { PATHS } from '@/lib/paths';

export type NavTone = 'yellow' | 'teal' | 'coral' | 'magenta' | 'gray' | 'purple' | 'pink';

export interface NavChild {
  label: string;
  to: string;
  icon: LucideIcon;
  tone: NavTone;
  action?: 'create';
}

export interface NavItem {
  label: string;
  icon: LucideIcon;
  tone: NavTone;
  to?: string;
  /** Other paths that belong to this item but do not start with `to`. */
  activePaths?: string[];
  children?: NavChild[];
}

export interface NavGroup {
  id: string;
  label?: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavGroup[] = [
  {
    id: 'main',
    items: [{ label: 'Dashboard', icon: LayoutGrid, tone: 'yellow', to: PATHS.admin.dashboard }],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      {
        label: 'Schools',
        icon: School,
        tone: 'teal',
        to: PATHS.admin.schools,
        children: [
          { label: 'View schools', to: PATHS.admin.schools, icon: School, tone: 'teal' },
          {
            label: 'Add school',
            to: PATHS.admin.schoolNew,
            icon: Plus,
            tone: 'coral',
            action: 'create',
          },
          { label: 'Classes', to: PATHS.admin.classSections, icon: LayoutGrid, tone: 'magenta' },
          {
            label: 'Add class',
            to: PATHS.admin.classSectionNew,
            icon: Plus,
            tone: 'coral',
            action: 'create',
          },
        ],
      },
      {
        label: 'Teachers',
        icon: GraduationCap,
        tone: 'magenta',
        to: PATHS.admin.teachers,
        children: [
          {
            label: 'View teachers',
            to: PATHS.admin.teachers,
            icon: GraduationCap,
            tone: 'magenta',
          },
          {
            label: 'Add teacher',
            to: PATHS.admin.teacherNew,
            icon: Plus,
            tone: 'coral',
            action: 'create',
          },
        ],
      },
      {
        label: 'Students',
        icon: User,
        tone: 'yellow',
        to: PATHS.admin.students,
        children: [
          { label: 'View students', to: PATHS.admin.students, icon: User, tone: 'yellow' },
          {
            label: 'Add student',
            to: PATHS.admin.studentNew,
            icon: Plus,
            tone: 'coral',
            action: 'create',
          },
        ],
      },
      {
        label: 'Admins',
        icon: ShieldCheck,
        tone: 'magenta',
        to: PATHS.admin.admins,
        children: [
          { label: 'View admins', to: PATHS.admin.admins, icon: ShieldCheck, tone: 'magenta' },
          {
            label: 'Add admin',
            to: PATHS.admin.adminNew,
            icon: Plus,
            tone: 'coral',
            action: 'create',
          },
        ],
      },
      { label: 'Credential Resets', icon: Lock, tone: 'gray', to: PATHS.admin.credentialResets },
    ],
  },
  {
    id: 'content',
    label: 'Content',
    items: [
      {
        label: 'Courses & Lessons',
        icon: BookOpen,
        tone: 'teal',
        to: PATHS.admin.courses,
        // The lesson editor is opened from a course curriculum.
        activePaths: [`${PATHS.admin.base}/lessons`],
      },
      { label: 'Asset Library', icon: FileImage, tone: 'yellow', to: PATHS.admin.assets },
      { label: 'Deliveries', icon: UsersRound, tone: 'coral', to: PATHS.admin.deliveries },
      {
        label: 'Assignments',
        icon: ClipboardList,
        tone: 'pink',
        to: PATHS.admin.assignmentTemplates,
      },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    items: [
      { label: 'Subscriptions', icon: CreditCard, tone: 'magenta', to: PATHS.admin.subscriptions },
    ],
  },
];
