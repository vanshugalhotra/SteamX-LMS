import { describe, expect, it } from 'vitest';
import {
  actionLabel,
  changeRows,
  detailRows,
  highlights,
  recordEvent,
} from './audit-display';
import type { AuditLog } from './types';

const entry = (fields: Partial<AuditLog>): AuditLog => ({
  id: 'entry-1',
  createdAt: '2026-12-31T10:00:00.000Z',
  actor: { id: 'admin-1', name: 'Priya Rao', steamxId: 'ADM-PRIYA', role: 'admin' },
  action: 'user.updated',
  target: { type: 'user', id: 'user-1', name: 'Alex Morgan' },
  schoolId: null,
  changes: null,
  details: null,
  requestId: null,
  ...fields,
});

const values = (changes: AuditLog['changes']) =>
  changeRows(entry({ changes })).map(({ label, before, after }) => [label, before, after]);

describe('audit entry display', () => {
  it('names the action in words', () => {
    expect(actionLabel('user.password_reset')).toBe('Password reset');
    expect(actionLabel('delivery.students_enrolled')).toBe('Students enrolled');
    expect(actionLabel('user.steamx_id_changed')).toBe('STEAMX ID changed');
  });

  it('shows old and new values as an admin knows them', () => {
    expect(
      values({
        endDate: { old: '2026-12-31', new: '2027-03-31' },
        audience: { old: null, new: 'TEACHER_ONLY' },
        allowResubmission: { old: false, new: true },
        gradePercent: { old: 55, new: 80 },
      }),
    ).toEqual([
      ['End date', '31 Dec 2026', '31 Mar 2027'],
      ['Audience', 'Empty', 'Teacher only'],
      ['Allow resubmission', 'No', 'Yes'],
      ['Grade', '55%', '80%'],
    ]);
  });

  it('calls active content Published, as its own pages do', () => {
    const status = (type: 'course' | 'school') =>
      changeRows(
        entry({
          target: { type, id: 'id', name: 'Name' },
          changes: { status: { old: 'INACTIVE', new: 'ACTIVE' } },
        }),
      )[0].after;
    expect(status('course')).toBe('Published');
    expect(status('school')).toBe('Active');
  });

  it('never rewrites text that a person typed', () => {
    expect(values({ title: { old: 'DRAFT_ONE', new: '2026-12-31' } })).toEqual([
      ['Title', 'DRAFT_ONE', '2026-12-31'],
    ]);
  });

  it('says how far apart numbers and dates are', () => {
    const rows = changeRows(
      entry({
        changes: {
          endDate: { old: '2026-12-31', new: '2027-01-30' },
          dueAt: { old: '2026-12-31T10:00:00.000Z', new: '2026-12-30T10:00:00.000Z' },
          maxDeliveries: { old: 5, new: 9 },
          gradePercent: { old: 80, new: 55 },
          title: { old: '5', new: '9' },
        },
      }),
    );
    expect(rows.map(({ distance }) => distance)).toEqual([
      '30 days later',
      '1 day earlier',
      '+4',
      '-25 points',
      undefined,
    ]);
  });

  it('marks only the words that changed in typed text', () => {
    const diff = (before: string, after: string) =>
      changeRows(entry({ changes: { title: { old: before, new: after } } }))[0].diff;
    expect(diff('Intro to Robots 1', 'Intro to Smart Robots 1')).toEqual({
      start: 'Intro to ',
      removed: '',
      added: 'Smart ',
      end: 'Robots 1',
    });
    expect(diff('Robots', 'Circuits')).toBeUndefined();
  });

  it('explains edited questions when their number stays the same', () => {
    const [same] = changeRows(entry({ changes: { questions: { old: 3, new: 3 } } }));
    const [more] = changeRows(entry({ changes: { questions: { old: 3, new: 4 } } }));
    expect(same.note).toBeDefined();
    expect(more.note).toBeUndefined();
  });

  it('lists people by name and leaves out bare ids', () => {
    const students = [
      { id: 'a', name: 'Sam Lee', steamxId: 'NORTH-SAM', oldStatus: null },
      { id: 'b', name: 'Mia Roy', steamxId: 'NORTH-MIA', oldStatus: 'REMOVED' },
    ];
    expect(detailRows(entry({ details: { courseId: 'c', students } }))).toEqual([
      {
        field: 'students',
        label: 'Students',
        values: ['Sam Lee (NORTH-SAM)', 'Mia Roy (NORTH-MIA)'],
      },
    ]);
  });

  // The same cases as the API filter in audit-logs.e2e-spec.ts, so tabs and badges agree.
  it.each<[string, AuditLog['changes'], string]>([
    ['course.created', null, 'added'],
    ['asset.file_uploaded', { file: { old: null, new: 'a.pdf' } }, 'added'],
    ['asset.file_uploaded', { file: { old: 'a.pdf', new: 'b.pdf' } }, 'modified'],
    ['delivery.teacher_removed', null, 'modified'],
    ['subscription.revoked', { endDate: { old: '2026-12-31', new: '2026-06-30' } }, 'modified'],
    ['subscription.revoked', { endDate: { old: '2026-12-31', new: null } }, 'deleted'],
    ['course.deleted', null, 'deleted'],
  ])('sorts %s with %j as %s', (action, changes, event) => {
    expect(recordEvent(entry({ action, changes }))).toBe(event);
  });

  it('lists the values of a new record without its name and empty fields', () => {
    const changes = {
      name: { old: null, new: 'Alex Morgan' },
      email: { old: null, new: null },
      status: { old: null, new: 'ACTIVE' },
    };
    expect(highlights(entry({ action: 'user.created', changes }))).toEqual([
      { field: 'status', label: 'Status', value: 'Active' },
    ]);
  });
});
