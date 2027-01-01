/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Read from disk when the test runs: a cached import.meta.glob misses newly added pages.
const features = resolve(import.meta.dirname, '../features');
const pages = readdirSync(features, { recursive: true, encoding: 'utf8' }).filter((file) =>
  /[\\/]pages[\\/][^\\/]*Page\.tsx$/.test(file),
);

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
    const withoutTitle = pages
      .filter((file) => !readFileSync(resolve(features, file), 'utf8').includes('usePageTitle('))
      .map((file) => basename(file, '.tsx'));

    expect(withoutTitle.sort()).toEqual([...TITLE_SET_BY_SHARED_SCREEN].sort());
  });
});
