import { describe, expect, it } from 'vitest';
import { describeDueDate, isDueWithinWeek } from './due-date';

const now = new Date(2026, 11, 27, 22, 0);
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour, 0).toISOString();

describe('describeDueDate', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(describeDueDate(at(28, 1), now)).toMatch(/^Due tomorrow, /);
    expect(describeDueDate(at(27, 23), now)).toMatch(/^Due today, /);
    expect(describeDueDate(at(27, 1), now)).toMatch(/^Due today, /);
    expect(describeDueDate(at(26, 23), now)).toMatch(/^Due yesterday, /);
    expect(describeDueDate(at(32), now)).toBe('Due in 5 days');
    expect(describeDueDate(at(20), now)).toBe('Due 7 days ago');
    expect(describeDueDate(null, now)).toBe('No due date');
  });
});

describe('isDueWithinWeek', () => {
  it('leaves out past dates and dates more than 7 days away', () => {
    expect(isDueWithinWeek(at(27, 21), now)).toBe(false);
    expect(isDueWithinWeek(at(27, 23), now)).toBe(true);
    expect(isDueWithinWeek(at(34, 21), now)).toBe(true);
    expect(isDueWithinWeek(at(34, 23), now)).toBe(false);
    expect(isDueWithinWeek(null, now)).toBe(false);
  });
});
