import { describe, expect, it } from 'vitest';
import { PATHS } from '@/lib/paths';
import { getReturnPath } from './redirects';

describe('getReturnPath', () => {
  it('returns an in-app path, including its query string', () => {
    expect(getReturnPath({ from: `${PATHS.admin.schools}?page=2` })).toBe(
      `${PATHS.admin.schools}?page=2`,
    );
  });

  it('accepts a page under every portal base from PATHS', () => {
    for (const path of [PATHS.admin.dashboard, PATHS.teacher.dashboard, PATHS.student.dashboard]) {
      expect(getReturnPath({ from: path })).toBe(path);
    }
  });

  it('ignores paths outside the app', () => {
    expect(getReturnPath({ from: '/login' })).toBeUndefined();
    expect(getReturnPath({ from: 'https://evil.example/steamx/admin' })).toBeUndefined();
    expect(getReturnPath({ from: '//evil.example/steamx/admin' })).toBeUndefined();
  });

  it('ignores missing or non-string state', () => {
    expect(getReturnPath(undefined)).toBeUndefined();
    expect(getReturnPath(null)).toBeUndefined();
    expect(getReturnPath({})).toBeUndefined();
    expect(getReturnPath({ from: 42 })).toBeUndefined();
  });
});
