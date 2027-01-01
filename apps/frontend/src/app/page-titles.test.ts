import { describe, expect, it } from 'vitest';

const pages = import.meta.glob<string>(['../features/**/pages/*Page.tsx', '!**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** These only wrap a shared screen, which sets the title for them. */
const TITLE_SET_BY_SHARED_SCREEN = [
  'AdminEditPage',
  'TeacherEditPage',
  'StudentEditPage',
  'SubscriptionEditPage',
  'SubscriptionRenewPage',
];

describe('page titles', () => {
  it('are set by every page', () => {
    const withoutTitle = Object.entries(pages)
      .filter(([, source]) => !source.includes('usePageTitle('))
      .map(([path]) => path.replace(/^.*\/|\.tsx$/g, ''));

    expect(withoutTitle.sort()).toEqual([...TITLE_SET_BY_SHARED_SCREEN].sort());
  });
});
