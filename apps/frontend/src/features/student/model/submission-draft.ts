/**
 * Answers not submitted yet, kept in this browser tab. Not in localStorage: students share school
 * computers. Logging out clears sessionStorage; a session that only ended keeps the draft.
 */
interface SubmissionDraft {
  /** The submission the draft was based on. After a newer one the draft is out of date. */
  submittedAt: string | null;
  answers: Record<string, string>;
}

export const draftKey = (studentId: string, deliveryId: string, assignmentId: string) =>
  `assignment-draft:${studentId}:${deliveryId}:${assignmentId}`;

export function readDraft(key: string, submittedAt: string | null): Record<string, string> {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? 'null') as SubmissionDraft | null;
    return draft?.submittedAt === submittedAt ? draft.answers : {};
  } catch {
    // Storage can be blocked in the browser. The student then starts from the last submission.
    return {};
  }
}

export function saveDraft(key: string, draft: SubmissionDraft) {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Blocked or full: the answers are still on the page.
  }
}

export function removeDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Blocked storage holds no draft.
  }
}
