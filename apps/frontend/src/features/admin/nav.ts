/** Admin pages and shortcuts, shared by the sidebar, the page search and the browser tab title. */
import type { IconName } from '@/components/PortalIcon';
import { PATHS } from '@/lib/paths';

export interface NavChild {
  label: string;
  to: string;
  action?: 'create';
}

export interface NavItem {
  label: string;
  icon: IconName;
  to: string;
  /** Other paths that belong to this item but do not start with `to`. */
  activePaths?: string[];
  children?: NavChild[];
  /** Other words people search for to find this page. */
  keywords?: string;
}

export interface NavGroup {
  id: string;
  label?: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavGroup[] = [
  {
    id: 'main',
    items: [{ label: 'Dashboard', icon: 'dashboard', to: PATHS.admin.dashboard, keywords: 'home' }],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      {
        label: 'Schools',
        icon: 'schools',
        to: PATHS.admin.schools,
        children: [
          { label: 'View schools', to: PATHS.admin.schools },
          { label: 'Add school', to: PATHS.admin.schoolNew, action: 'create' },
        ],
      },
      {
        label: 'Classes',
        icon: 'classes',
        to: PATHS.admin.classSections,
        keywords: 'section grade',
        children: [
          { label: 'View classes', to: PATHS.admin.classSections },
          { label: 'Add class', to: PATHS.admin.classSectionNew, action: 'create' },
        ],
      },
      {
        label: 'Teachers',
        icon: 'teachers',
        to: PATHS.admin.teachers,
        children: [
          { label: 'View teachers', to: PATHS.admin.teachers },
          { label: 'Add teacher', to: PATHS.admin.teacherNew, action: 'create' },
        ],
      },
      {
        label: 'Students',
        icon: 'students',
        to: PATHS.admin.students,
        children: [
          { label: 'View students', to: PATHS.admin.students },
          { label: 'Add student', to: PATHS.admin.studentNew, action: 'create' },
        ],
      },
      {
        label: 'Admins',
        icon: 'admins',
        to: PATHS.admin.admins,
        children: [
          { label: 'View admins', to: PATHS.admin.admins },
          { label: 'Add admin', to: PATHS.admin.adminNew, action: 'create' },
        ],
      },
      {
        label: 'Credential Resets',
        icon: 'resets',
        to: PATHS.admin.credentialResets,
        keywords: 'reset password forgot',
      },
    ],
  },
  {
    id: 'content',
    label: 'Content',
    items: [
      {
        label: 'Courses & Lessons',
        icon: 'courses',
        to: PATHS.admin.courses,
        // The lesson editor is opened from a course curriculum.
        activePaths: [`${PATHS.admin.base}/lessons`],
        keywords: 'curriculum module',
      },
      {
        label: 'Asset Library',
        icon: 'assets',
        to: PATHS.admin.assets,
        keywords: 'file video image upload',
      },
      {
        label: 'Assignments',
        icon: 'assignments',
        to: PATHS.admin.assignmentTemplates,
        keywords: 'quiz questions homework',
      },
    ],
  },
  {
    id: 'access',
    label: 'School access',
    items: [
      {
        label: 'Subscriptions',
        icon: 'subscriptions',
        to: PATHS.admin.subscriptions,
        keywords: 'renew billing expired',
      },
      {
        label: 'Deliveries',
        icon: 'deliveries',
        to: PATHS.admin.deliveries,
        keywords: 'enroll release',
      },
    ],
  },
  {
    id: 'records',
    label: 'Records',
    items: [
      {
        label: 'Audit Log',
        icon: 'audit',
        to: PATHS.admin.auditLogs,
        keywords: 'history changes activity who',
      },
    ],
  },
];

/** Create pages without a link in the sidebar. The page search offers them as quick actions. */
export const ADMIN_EXTRA_ACTIONS: { label: string; group: string; icon: IconName; to: string }[] = [
  {
    label: 'Add subscription',
    group: 'Subscriptions',
    icon: 'subscriptions',
    to: PATHS.admin.subscriptionNew,
  },
  { label: 'Add delivery', group: 'Deliveries', icon: 'deliveries', to: PATHS.admin.deliveryNew },
  { label: 'Add course', group: 'Courses & Lessons', icon: 'courses', to: PATHS.admin.courseNew },
  { label: 'Upload asset', group: 'Asset Library', icon: 'assets', to: PATHS.admin.assetUpload },
  {
    label: 'Add assignment',
    group: 'Assignments',
    icon: 'assignments',
    to: PATHS.admin.assignmentTemplateNew,
  },
];

export function matchesPath(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

/** An item is active on its own path, its other paths and their sub-paths. */
export function isNavItemActive(pathname: string, item: NavItem) {
  return [item.to, ...(item.activePaths ?? [])].some((path) => matchesPath(pathname, path));
}

/** The sidebar item the page belongs to. */
export function findNavItem(pathname: string) {
  return ADMIN_NAV.flatMap((group) => group.items).find((item) => isNavItemActive(pathname, item));
}
