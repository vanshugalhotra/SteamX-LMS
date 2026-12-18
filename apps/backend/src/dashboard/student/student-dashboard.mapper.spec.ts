import { describe, expect, it } from 'vitest';
import { feedbackPreview } from './student-dashboard.mapper.js';

describe('feedbackPreview', () => {
  it('trims feedback and returns null for empty values', () => {
    expect(feedbackPreview(null)).toBeNull();
    expect(feedbackPreview(' \t\n ')).toBeNull();
    expect(feedbackPreview('  Clear feedback.  ')).toBe('Clear feedback.');
  });

  it('leaves 120 characters untouched and shortens longer feedback', () => {
    const exactlyAtLimit = 'a'.repeat(120);
    expect(feedbackPreview(exactlyAtLimit)).toBe(exactlyAtLimit);
    expect(feedbackPreview(`${'a'.repeat(120)}b`)).toBe(`${'a'.repeat(120)}…`);
    expect(feedbackPreview(`${'a'.repeat(119)}  b`)).toBe(`${'a'.repeat(119)}…`);
  });
});
