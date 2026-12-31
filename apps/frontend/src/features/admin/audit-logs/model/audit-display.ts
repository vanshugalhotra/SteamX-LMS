/** Turns the stored names and values of an audit entry into words an admin can read. */
import {
  calendarDaysBetween,
  formatDate,
  formatDateTime,
  formatDayMonthYear,
} from '@/lib/date-helper';
import { plural } from '@/lib/plural';
import type { AuditEvent, AuditLog, AuditTargetType } from './types';

const FIELD_LABELS: Record<string, string> = {
  steamxId: 'STEAMX ID',
  dueAt: 'Due date',
  thumbnailKey: 'Thumbnail',
  gradePercent: 'Grade',
  className: 'Class',
  sectionName: 'Section',
};

/** Fields holding a fixed word such as TEACHER_ONLY. Other text is shown exactly as it was typed. */
const WORD_FIELDS = new Set(['status', 'audience', 'role', 'type']);

const DATE_FIELDS = new Set(['startDate', 'endDate', 'dueAt']);

/** These can be edited while the stored count or filename stays the same. */
const SAME_VALUE_NOTES: Record<string, string> = {
  questions: 'Same number, but the questions or answers were edited',
  file: 'Replaced by a file with the same name',
};

/** Stored as ACTIVE, but every other page calls them Published. */
const PUBLISHABLE = new Set<AuditTargetType>(['course', 'module', 'lesson']);

const EMPTY = 'Empty';

const NEAR_DAYS = new Map([
  [0, 'Today'],
  [1, 'Yesterday'],
]);

export interface ChangeRow {
  field: string;
  label: string;
  before: string;
  after: string;
  /** Explains a change whose two values look the same. */
  note?: string;
  /** How far apart two numbers or dates are, e.g. "+4" or "90 days later". */
  distance?: string;
  /** For typed text that only changed in part. */
  diff?: TextDiff;
}

/** The words around a change, and the words that differ. */
interface TextDiff {
  start: string;
  removed: string;
  added: string;
  end: string;
}

export interface DetailRow {
  field: string;
  label: string;
  values: string[];
}

export interface ValueRow {
  field: string;
  label: string;
  value: string;
}

/** One line of the list: either a change, or a value of a new or deleted record. */
type Highlight = ChangeRow | ValueRow;

/** What happened to the record itself. Must match the API's `event` filter (audit-events.ts). */
export function recordEvent({ action, changes }: AuditLog): AuditEvent {
  if (/\.(deleted|purged)$/.test(action)) return 'deleted';
  if (/\.(created|granted|copied)$/.test(action)) return 'added';
  // An upload can replace a file, and revoking can only end a subscription earlier.
  if (action === 'asset.file_uploaded' && changes?.file.old === null) return 'added';
  if (action === 'subscription.revoked' && changes?.endDate.new === null) return 'deleted';
  return 'modified';
}

/** What is worth reading in the list. The dialog shows everything. */
export function highlights(entry: AuditLog): Highlight[] {
  const details = detailRows(entry).map(({ field, label, values }) => ({
    field,
    label,
    value: values.join(', '),
  }));
  if (recordEvent(entry) === 'modified') return [...changeRows(entry), ...details];
  // The record's name has a column of its own.
  return [...valueRows(entry), ...details].filter(
    ({ value }) => value !== EMPTY && value !== entry.target.name,
  );
}

/** The values of a new or deleted record, which have no other side to compare with. */
export function valueRows(entry: AuditLog): ValueRow[] {
  const isDeleted = recordEvent(entry) === 'deleted';
  return changeRows(entry).map(({ field, label, before, after }) => ({
    field,
    label,
    value: isDeleted ? before : after,
  }));
}

/** "Today", "Yesterday" or the date. */
export function dayLabel(createdAt: string, now = new Date()) {
  const near = NEAR_DAYS.get(calendarDaysBetween(new Date(createdAt), now));
  return (
    near ?? formatDate(createdAt, 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  );
}

/** The action without its record type: "user.password_reset" becomes "Password reset". */
export function actionLabel(action: string) {
  const words = action.slice(action.indexOf('.') + 1).replace('steamx_id', 'STEAMX ID');
  return sentenceCase(words.replaceAll('_', ' '));
}

/** Only when the action says more than Added, Modified or Deleted, e.g. "Password reset". */
export function specificAction(action: string) {
  return /\.(created|updated|deleted)$/.test(action) ? undefined : actionLabel(action);
}

export function roleLabel(role: string) {
  return sentenceCase(role);
}

export function changeRows({ changes, target }: AuditLog): ChangeRow[] {
  const format = (field: string, value: unknown) =>
    field === 'status' && value === 'ACTIVE' && PUBLISHABLE.has(target.type)
      ? 'Published'
      : formatValue(field, value);
  return Object.entries(changes ?? {}).map(([field, change]) => {
    const before = format(field, change.old);
    const after = format(field, change.new);
    return {
      field,
      label: fieldLabel(field),
      before,
      after,
      note: before === after ? SAME_VALUE_NOTES[field] : undefined,
      distance: distanceBetween(field, change.old, change.new),
      diff: diffText(field, change.old, change.new),
    };
  });
}

/** Leaves out bare ids, which mean nothing to an admin. */
export function detailRows({ details }: AuditLog): DetailRow[] {
  return Object.entries(details ?? {}).flatMap(([field, value]) => {
    if (field.endsWith('Id')) return [];
    if (field === 'deletedRows') {
      const counts = Object.values(value as Record<string, number>);
      const total = counts.reduce((sum, count) => sum + count, 0);
      return [{ field, label: 'Records deleted', values: [total.toLocaleString()] }];
    }
    const values = (Array.isArray(value) ? value : [value]).map((item) => formatValue(field, item));
    return [{ field, label: fieldLabel(field), values }];
  });
}

function distanceBetween(field: string, before: unknown, after: unknown) {
  if (typeof before === 'number' && typeof after === 'number') {
    const change = after - before;
    // A content version always goes up by one.
    if (change === 0 || field === 'version') return undefined;
    const amount = Math.abs(change).toLocaleString();
    return `${change > 0 ? '+' : '-'}${amount}${field === 'gradePercent' ? ' points' : ''}`;
  }
  if (!DATE_FIELDS.has(field) || typeof before !== 'string' || typeof after !== 'string') {
    return undefined;
  }
  const days = calendarDaysBetween(toLocalDate(before), toLocalDate(after));
  if (!days) return undefined;
  return `${plural(Math.abs(days), 'day')} ${days > 0 ? 'later' : 'earlier'}`;
}

/** A date without a time means that day here, not midnight in London. */
function toLocalDate(value: string) {
  return new Date(value.includes('T') ? value : `${value}T00:00:00`);
}

/** Compares whole words. Undefined when nothing stayed the same, or the text was not typed. */
function diffText(field: string, before: unknown, after: unknown): TextDiff | undefined {
  if (typeof before !== 'string' || typeof after !== 'string') return undefined;
  if (DATE_FIELDS.has(field) || WORD_FIELDS.has(field) || before === after) return undefined;
  const old = before.split(/(\s+)/);
  const next = after.split(/(\s+)/);
  const shortest = Math.min(old.length, next.length);
  let start = 0;
  while (start < shortest && old[start] === next[start]) start++;
  let end = 0;
  while (end < shortest - start && old.at(-1 - end) === next.at(-1 - end)) end++;
  if (start + end === 0) return undefined;
  return {
    start: old.slice(0, start).join(''),
    removed: old.slice(start, old.length - end).join(''),
    added: next.slice(start, next.length - end).join(''),
    end: old.slice(old.length - end).join(''),
  };
}

function fieldLabel(field: string) {
  return (
    FIELD_LABELS[field] ??
    sentenceCase(field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`))
  );
}

function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return EMPTY;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    return field === 'gradePercent' ? `${String(value)}%` : value.toLocaleString();
  }
  if (typeof value === 'string') {
    if (field === 'dueAt') return formatDateTime(value);
    if (field === 'startDate' || field === 'endDate') return formatDayMonthYear(value);
    if (field === 'type' && value === 'PDF') return value;
    return WORD_FIELDS.has(field) ? sentenceCase(value.toLowerCase().replaceAll('_', ' ')) : value;
  }
  if (Array.isArray(value)) return value.map((item) => formatValue(field, item)).join('\n');
  return formatRecord(value as Record<string, unknown>);
}

/** A person, lesson, delivery or rubric category stored with its name. */
function formatRecord(record: Record<string, unknown>) {
  const name = record.name ?? record.title;
  if (typeof name !== 'string') return JSON.stringify(record);
  if (typeof record.steamxId === 'string') return `${name} (${record.steamxId})`;
  return typeof record.description === 'string' ? `${name}: ${record.description}` : name;
}

function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
