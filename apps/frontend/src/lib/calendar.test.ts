import { describe, expect, it } from 'vitest';
import { addMonths, monthWeeks } from './calendar';

describe('calendar', () => {
  it('stays in the next month when that month is shorter', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });

  it('starts weeks on Monday and covers the whole month', () => {
    const weeks = monthWeeks('2027-08-20');
    expect(weeks[0][0]).toBe('2027-07-26');
    expect(weeks.flat()).toContain('2027-08-31');
  });
});
