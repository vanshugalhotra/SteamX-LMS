import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePageTitle } from './use-page-title';

describe('usePageTitle', () => {
  it('ends every title with the app name', () => {
    renderHook(() => {
      usePageTitle('Add school', 'Schools');
    });

    expect(document.title).toBe('Add school · Schools · STEAMX LMS');
  });

  it('changes the title when the record name arrives', () => {
    const { rerender } = renderHook(
      ({ name }: { name?: string }) => {
        usePageTitle(name ?? 'School', 'Schools');
      },
      { initialProps: {} },
    );
    expect(document.title).toBe('School · Schools · STEAMX LMS');

    rerender({ name: 'Greenfield' });

    expect(document.title).toBe('Greenfield · Schools · STEAMX LMS');
  });
});
