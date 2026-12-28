import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthProfile } from '@/features/auth/api/api';
import { fetchAssignmentDefaults } from '@/features/assignments/api/api';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import { sessionQueryOptions } from '@/features/auth/queries';
import { ApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import {
  fetchAllStudentCourses,
  fetchStudentAssignment,
  fetchStudentDeliveryOutline,
  initializeStudentSubmissionUpload,
  submitStudentAssignment,
} from '../api/api';
import { putSubmissionFile } from '../api/put-submission-file';
import type {
  StudentAssignmentDetail,
  StudentAssignmentSubmission,
  StudentLearningCourse,
  StudentLearningOutline,
} from '../model/types';
import { StudentAssignmentDetailPage } from './StudentAssignmentDetailPage';

vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  submitStudentAssignment: vi.fn(),
  initializeStudentSubmissionUpload: vi.fn(),
  fetchStudentSubmissionFileDownload: vi.fn(),
}));
vi.mock('@/features/assignments/api/api', () => ({
  fetchAssignmentDefaults: vi.fn(),
}));
vi.mock('../api/put-submission-file', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/put-submission-file')>()),
  putSubmissionFile: vi.fn(),
}));

const mockedFetchAllCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchDetail = vi.mocked(fetchStudentAssignment);
const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedSubmit = vi.mocked(submitStudentAssignment);

const course: StudentLearningCourse = {
  deliveryId: '11111111-1111-1111-1111-111111111111',
  course: { id: 'course-1', title: 'Robotics', description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 4,
  completedLessons: 2,
  subscriptionActive: true,
};

const outline: StudentLearningOutline = {
  deliveryId: course.deliveryId,
  course: { id: 'course-1', title: 'Robotics' },
  modules: [
    {
      id: 'module-1',
      title: 'Sensors',
      position: 1,
      lessons: [{ id: 'lesson-1', title: 'Sensor basics', position: 1, completed: false }],
    },
  ],
};

const detail: StudentAssignmentDetail = {
  id: '22222222-2222-2222-2222-222222222222',
  title: 'Sensors quiz',
  description: 'Identify sensor types and explain each use.',
  dueAt: '2099-12-12T17:00:00.000Z',
  // The API sets a module or a lesson, never both.
  moduleId: null,
  lessonId: 'lesson-1',
  allowResubmission: true,
  canSubmit: true,
  isLate: false,
  rubric: [{ name: 'Understanding', description: 'Shows clear understanding.' }],
  items: [
    {
      id: 'item-1',
      position: 1,
      type: 'SINGLE_CHOICE',
      prompt: 'Which sensor detects distance?',
      config: null,
      options: [{ id: 'option-1', position: 1, text: 'Ultrasonic' }],
    },
  ],
  submission: null,
};

const revokeObjectURL = vi.fn();
const PAST = '2026-01-10T17:00:00.000Z';

const fileItem = {
  id: 'file-item',
  position: 1,
  type: 'FILE_UPLOAD' as const,
  prompt: 'Upload your project.',
  config: { maxFiles: 1, maxSizeMb: 5, allowedTypes: ['PDF', 'IMAGE'] },
  options: [],
};
const textItem = {
  id: 'text-item',
  position: 1,
  type: 'TEXT' as const,
  prompt: 'Explain the sensor choice.',
  config: { maxLength: 60 },
  options: [],
};

const sent = (changes: Partial<NonNullable<StudentAssignmentDetail['submission']>> = {}) => ({
  state: 'SUBMITTED' as const,
  submittedAt: '2026-01-09T10:00:00.000Z',
  isLate: false,
  answers: [{ itemId: 'item-1', answerText: null, selectedOptionId: 'option-1', isCorrect: null }],
  files: [],
  grade: null,
  ...changes,
});
const teacherGrade = {
  percent: 85.13,
  level: '4-',
  letter: 'A-',
  rubricLevels: ['4-'],
  feedback: 'Clear work.\nAdd a drawing.',
  gradedAt: '2026-01-11T11:00:00.000Z',
};
const textAnswer = {
  itemId: textItem.id,
  answerText: 'It is close',
  selectedOptionId: null,
  isCorrect: null,
};

function renderDetail(studentId = 'student-1') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const profile: AuthProfile = {
    id: studentId,
    steamxId: 'SX-1',
    name: 'Alex',
    roleKey: 'STUDENT',
    userType: 'STUDENT',
    schoolId: 'school-1',
    mustChangePassword: false,
  };
  queryClient.setQueryData(sessionQueryOptions.queryKey, () => profile);
  return render(
    <TestRouter initialEntries={[PATHS.student.assignment(course.deliveryId, detail.id)]}>
      <QueryClientProvider client={queryClient}>
        <Link to={PATHS.student.assignment(course.deliveryId, detail.id)}>First one</Link>
        <Link to={PATHS.student.assignment(course.deliveryId, 'other')}>Other one</Link>
        <Routes>
          <Route
            path={`${PATHS.student.assignments}/:deliveryId/:assignmentId`}
            element={<StudentAssignmentDetailPage />}
          />
        </Routes>
      </QueryClientProvider>
    </TestRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = revokeObjectURL;
  mockedFetchAllCourses.mockReset().mockResolvedValue([course]);
  mockedFetchOutline.mockReset().mockResolvedValue(outline);
  mockedFetchDetail.mockReset().mockResolvedValue(detail);
  vi.mocked(fetchAssignmentDefaults)
    .mockReset()
    .mockResolvedValue({ gradeLevels: [{ code: '4-', letter: 'A-' }] } as AssignmentDefaults);
  vi.mocked(initializeStudentSubmissionUpload)
    .mockReset()
    .mockResolvedValue({
      pendingKey: 'pending-1',
      url: 'https://storage.test/upload',
      method: 'PUT',
      headers: {},
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
  vi.mocked(putSubmissionFile)
    .mockReset()
    .mockReturnValue({ promise: Promise.resolve(), abort: vi.fn() });
  mockedSubmit.mockReset().mockResolvedValue({
    state: 'SUBMITTED',
    submittedAt: '2026-01-09T10:00:00.000Z',
    isLate: false,
    answers: [],
    files: [],
    grade: null,
  } satisfies StudentAssignmentSubmission);
});

const submitButton = (name = 'Submit assignment') => screen.findByRole('button', { name });

describe('Student assignment page', () => {
  it('shows the facts, a clickable link in the instructions and the lesson of lesson work', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      description: 'Read this first:\n(https://example.org/guide). <b>Then</b> answer.',
    });
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Sensors quiz' })).toBeInTheDocument();
    expect(screen.getByText(/1 question · You can resubmit/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Sensor basics' })).toHaveAttribute(
      'href',
      PATHS.student.lesson(course.deliveryId, 'lesson-1'),
    );
    expect(screen.getByRole('link', { name: 'https://example.org/guide' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByText(/<b>Then<\/b> answer/)).toBeInTheDocument();
  });

  it('explains missing rubric marks instead of showing level codes', async () => {
    vi.mocked(fetchAssignmentDefaults).mockRejectedValue(new ApiError(500, 'Broken'));
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: sent({ state: 'GRADED', grade: teacherGrade }),
    });
    renderDetail();
    const result = await screen.findByRole('region', { name: 'Your result' });
    expect(await within(result).findByText(/We couldn't load your rubric marks/)).toBeVisible();
    expect(within(result).queryByText('4-')).not.toBeInTheDocument();
  });

  it('names the browser tab after the assignment', async () => {
    renderDetail();
    await submitButton();
    expect(document.title).toBe('Sensors quiz · Assignments · SteamX LMS');
  });

  it('gives a reference for support when the page fails to load', async () => {
    mockedFetchDetail.mockRejectedValue(new ApiError(500, 'Broken', { requestId: 'req-42' }));
    renderDetail();
    expect(await screen.findByText("We couldn't load this assignment")).toBeInTheDocument();
    expect(screen.getByText('req-42')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('works without the outline and the course list', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(500, 'Broken'));
    mockedFetchAllCourses.mockRejectedValue(new ApiError(500, 'Broken'));
    renderDetail();
    expect(await submitButton()).toBeEnabled();
  });

  it.each([
    [403, /Access to this course has ended/, false],
    [404, /Check the link/, false],
    [400, /Check the link/, false],
    [500, /Something went wrong/i, true],
  ])('explains a %i, and offers a retry only when it can help', async (status, text, canRetry) => {
    mockedFetchDetail.mockRejectedValue(new ApiError(status, 'Failed'));
    renderDetail();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(canRetry ? 1 : 0);
    expect(screen.getByRole('link', { name: 'Back to assignments' })).toBeInTheDocument();
  });

  it('shows the result, rubric letters and marks of finished work as text', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      canSubmit: false,
      submission: sent({
        state: 'GRADED',
        grade: teacherGrade,
        answers: [
          { itemId: 'item-1', answerText: null, selectedOptionId: 'option-1', isCorrect: false },
        ],
      }),
    });
    renderDetail();

    const result = await screen.findByRole('region', { name: 'Your result' });
    expect(within(result).getByText('A- · 85%')).toBeInTheDocument();
    expect(within(result).getByText(/Clear work/)).toBeInTheDocument();
    expect(await within(result).findByText('A-')).toBeInTheDocument();
    expect(screen.getByText('Wrong')).toBeInTheDocument();
    expect(screen.getByText("Submitted. You can't change this work.")).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ubmit/ })).not.toBeInTheDocument();
  });
});

describe('Submitting an assignment', () => {
  it('asks for missing answers, then confirms at the top after the page reloaded', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      items: [detail.items[0], { ...textItem, position: 2 }],
    });
    mockedFetchDetail.mockResolvedValue({ ...detail, submission: sent() });
    const user = userEvent.setup();
    renderDetail();

    await user.click(await submitButton());
    expect(screen.getByText('Write an answer.')).toBeInTheDocument();
    expect(screen.getByText('Select one option.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toHaveFocus();
    expect(mockedSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: 'Ultrasonic' }));
    await user.type(screen.getByRole('textbox'), '#include <Servo.h>');
    await user.click(await submitButton());

    const notice = await screen.findByText(`Submitted ${formatDateTime(sent().submittedAt)}`, {
      exact: false,
      selector: 'div',
    });
    expect(notice.closest('[tabindex="-1"]')).toHaveFocus();
    expect(mockedSubmit).toHaveBeenCalledWith(course.deliveryId, detail.id, {
      answers: [
        { itemId: 'item-1', selectedOptionId: 'option-1' },
        { itemId: 'text-item', answerText: '#include <Servo.h>' },
      ],
    });
    expect(screen.getByRole('button', { name: 'Resubmit assignment' })).toBeDisabled();
    expect(sessionStorage).toHaveLength(0);
  });

  it('asks before one-time work is sent', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, allowResubmission: false });
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    await user.click(await submitButton());

    const dialog = await screen.findByRole('dialog', { name: 'Submit Sensors quiz?' });
    expect(within(dialog).getByText("You can't change it afterwards.")).toBeInTheDocument();
    expect(mockedSubmit).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Submit' }));
    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledTimes(1);
    });
  });

  it('warns when a resubmission removes the grade and makes on-time work late', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      dueAt: PAST,
      items: [textItem],
      submission: sent({ state: 'GRADED', grade: teacherGrade, answers: [textAnswer] }),
    });
    const user = userEvent.setup();
    renderDetail();

    expect(await submitButton('Resubmit assignment')).toBeDisabled();
    await user.type(screen.getByRole('textbox'), '!');
    await user.click(await submitButton('Resubmit assignment'));
    expect(
      await screen.findByText(
        'Your A- and feedback will be removed until your teacher grades again. The due date has passed, so this will count as late.',
      ),
    ).toBeInTheDocument();
    expect(mockedSubmit).not.toHaveBeenCalled();
  });

  it('lets the student cancel an upload and keeps the chosen file', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [fileItem] });
    let stop: (reason: Error) => void = () => undefined;
    vi.mocked(putSubmissionFile).mockReturnValue({
      promise: new Promise((_, reject) => {
        stop = reject;
      }),
      abort: () => {
        stop(new DOMException('Upload canceled.', 'AbortError'));
      },
    });
    const user = userEvent.setup();
    renderDetail();
    await user.upload(
      await screen.findByLabelText(/Upload your project/),
      new File(['x'], 'plan.pdf', { type: 'application/pdf' }),
    );
    await user.click(await submitButton());
    await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));

    expect(await submitButton()).toBeEnabled();
    expect(screen.getByText('plan.pdf')).toBeInTheDocument();
    expect(screen.getByText(/Ready to submit/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mockedSubmit).not.toHaveBeenCalled();
  });

  it('reads out the rules of a file question, and its error', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [fileItem] });
    const user = userEvent.setup();
    renderDetail();
    const input = await screen.findByLabelText(/Upload your project/);
    expect(input).toHaveAccessibleDescription(/Required · Up to 1 file · .+ each/);

    await user.click(await submitButton());
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Add at least one file\./);
  });

  it('shows what the server refused at the question', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [textItem] });
    mockedSubmit.mockRejectedValue(
      new ApiError(422, 'Invalid', {
        code: 'SUBMISSION_INVALID',
        details: [{ itemId: textItem.id, rule: 'answerTextTooLong' }],
      }),
    );
    const user = userEvent.setup();
    renderDetail();
    const answer = await screen.findByLabelText(/Explain the sensor choice/);
    await user.type(answer, 'It is close');
    await user.click(await submitButton());

    await waitFor(() => {
      expect(answer).toHaveAccessibleDescription(/This answer is too long\./);
    });
    expect(answer).toBeInvalid();
  });

  it('keeps the focus in the question after a file is removed', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [fileItem] });
    const user = userEvent.setup();
    renderDetail();
    const input = await screen.findByLabelText(/Upload your project/);
    await user.upload(input, new File(['x'], 'plan.pdf', { type: 'application/pdf' }));
    await user.click(screen.getByRole('button', { name: 'Remove plan.pdf' }));
    expect(input).toHaveFocus();
  });

  it('sends a double click once and locks the answers meanwhile', async () => {
    mockedSubmit.mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    await user.dblClick(await submitButton());

    expect(await screen.findByRole('button', { name: /Submitting/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeDisabled();
    expect(mockedSubmit).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new ApiError(0, 'Offline'), /We couldn't confirm your submission/],
    [new ApiError(500, 'Broken'), /We couldn't confirm your submission/],
    [
      new ApiError(403, 'Ended', { code: 'SUBSCRIPTION_EXPIRED' }),
      /Not submitted.*Access to this course has ended/,
    ],
  ])('keeps the answers after a failed submit (%s)', async (error, text) => {
    mockedSubmit.mockRejectedValue(error);
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    await user.click(await submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeChecked();
    expect(await submitButton()).toBeEnabled();
  });

  it('shows the submitted work when it was already sent from another tab', async () => {
    mockedSubmit.mockRejectedValue(
      new ApiError(409, 'Conflict', { code: 'SUBMISSION_ALREADY_EXISTS' }),
    );
    mockedFetchDetail
      .mockResolvedValueOnce(detail)
      .mockResolvedValue({ ...detail, canSubmit: false, submission: sent() });
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    await user.click(await submitButton());

    expect(await screen.findByText('You already submitted this work.')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Your answers' })).toBeInTheDocument();
  });
});

describe('Answer drafts', () => {
  beforeEach(() => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [textItem] });
  });

  it('come back after a reload, only for the same student', async () => {
    const user = userEvent.setup();
    const first = renderDetail('student-1');
    await user.type(await screen.findByRole('textbox'), 'Half an answer');
    first.unmount();

    const other = renderDetail('student-2');
    expect(await screen.findByRole('textbox')).toHaveValue('');
    other.unmount();

    renderDetail('student-1');
    expect(await screen.findByRole('textbox')).toHaveValue('Half an answer');
  });

  it('are ignored after a newer submission', async () => {
    const user = userEvent.setup();
    const first = renderDetail();
    await user.type(await screen.findByRole('textbox'), 'Old draft');
    first.unmount();

    mockedFetchDetail.mockResolvedValue({
      ...detail,
      items: [textItem],
      submission: sent({ answers: [textAnswer] }),
    });
    renderDetail();
    expect(await screen.findByRole('textbox')).toHaveValue('It is close');
  });
});

describe('File questions', () => {
  const pdf = (name: string) => new File(['%PDF-1.4'], name, { type: 'application/pdf' });

  beforeEach(() => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [fileItem] });
  });

  it('replaces the only file, and uploads it when submitting', async () => {
    const user = userEvent.setup();
    renderDetail();
    const input = await screen.findByLabelText(/Upload your project/);
    await user.upload(input, pdf('first.pdf'));
    await user.upload(input, pdf('better.pdf'));
    expect(screen.queryByText('first.pdf')).not.toBeInTheDocument();
    await user.click(await submitButton());

    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledWith(course.deliveryId, detail.id, {
        answers: [],
        files: [
          { itemId: 'file-item', files: [{ pendingKey: 'pending-1', filename: 'better.pdf' }] },
        ],
      });
    });
  });

  it('shows a picture and frees its memory when it is removed', async () => {
    const user = userEvent.setup();
    const { container } = renderDetail();
    await user.upload(
      await screen.findByLabelText(/Upload your project/),
      new File(['x'], 'IMG_2034.jpg', { type: 'image/jpeg' }),
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'blob:preview');
    await user.click(screen.getByRole('button', { name: 'Remove IMG_2034.jpg' }));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('does not submit when an upload fails, and tries again on the next click', async () => {
    vi.mocked(initializeStudentSubmissionUpload).mockRejectedValueOnce(new ApiError(0, 'Offline'));
    const user = userEvent.setup();
    renderDetail();
    await user.upload(await screen.findByLabelText(/Upload your project/), pdf('work.pdf'));
    await user.click(await submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Not submitted.');
    expect(mockedSubmit).not.toHaveBeenCalled();

    await user.click(await submitButton());
    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledTimes(1);
    });
  });

  it('uploads again after the storage dropped an expired upload', async () => {
    mockedSubmit.mockRejectedValueOnce(
      new ApiError(409, 'Expired', { code: 'SUBMISSION_UPLOAD_NOT_COMPLETE' }),
    );
    const user = userEvent.setup();
    renderDetail();
    await user.upload(await screen.findByLabelText(/Upload your project/), pdf('work.pdf'));
    await user.click(await submitButton());
    expect(await screen.findByText(/need to be uploaded again/)).toBeInTheDocument();

    await user.click(await submitButton());
    await waitFor(() => {
      expect(initializeStudentSubmissionUpload).toHaveBeenCalledTimes(2);
    });
  });

  it('blocks a question that is not set up correctly', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [{ ...fileItem, config: null }] });
    const user = userEvent.setup();
    renderDetail();
    expect(await screen.findByLabelText(/Upload your project/)).toBeDisabled();
    await user.click(await submitButton());
    expect(mockedSubmit).not.toHaveBeenCalled();
  });
});

/** The student comes back to the tab, which reloads the assignment. */
function returnToTab() {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

describe('Unsent work', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
  });

  it('is not carried into another assignment, and neither is the banner', async () => {
    mockedFetchDetail.mockImplementation((_delivery, id) =>
      Promise.resolve({ ...detail, id, title: `Quiz ${id}`, items: [textItem] }),
    );
    const user = userEvent.setup();
    renderDetail();

    // Both are opened once, so the second one comes straight from the cache.
    await screen.findByRole('textbox');
    await user.click(screen.getByRole('link', { name: 'Other one' }));
    await screen.findByRole('heading', { name: 'Quiz other' });
    await user.click(screen.getByRole('link', { name: 'First one' }));
    await user.type(await screen.findByRole('textbox'), 'Only for the first');
    await user.click(screen.getByRole('link', { name: 'Other one' }));
    await user.click(await screen.findByRole('button', { name: 'Leave' }));

    await screen.findByRole('heading', { name: 'Quiz other' });
    expect(screen.getByRole('textbox')).toHaveValue('');

    await user.type(screen.getByRole('textbox'), 'Sent');
    await user.click(await submitButton());
    expect(await screen.findByText(/^Submitted /, { selector: 'div' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'First one' }));
    await screen.findByRole('heading', { name: `Quiz ${detail.id}` });
    expect(screen.queryByText(/^Submitted /, { selector: 'div' })).not.toBeInTheDocument();
  });

  it('is warned about a grade that arrived after the page loaded', async () => {
    const open = { ...detail, items: [textItem], submission: sent({ answers: [textAnswer] }) };
    mockedFetchDetail.mockResolvedValue(open);
    const user = userEvent.setup();
    renderDetail();
    await user.type(await screen.findByRole('textbox'), '!');

    mockedFetchDetail.mockResolvedValue({
      ...open,
      submission: sent({ state: 'GRADED', grade: teacherGrade, answers: [textAnswer] }),
    });
    await user.click(await submitButton('Resubmit assignment'));

    expect(await screen.findByRole('dialog')).toHaveTextContent('Your A- and feedback');
    expect(screen.getByRole('textbox', { hidden: true })).toHaveValue('It is close!');
    expect(mockedSubmit).not.toHaveBeenCalled();
  });

  it('stays when the teacher saves the questions again', async () => {
    const file = { ...fileItem, position: 2 };
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [textItem, file] });
    const user = userEvent.setup();
    renderDetail();
    await user.type(await screen.findByRole('textbox'), 'My answer');
    await user.upload(
      screen.getByLabelText(/Upload your project/),
      new File(['%PDF-1.4'], 'work.pdf', { type: 'application/pdf' }),
    );

    // Saving gives every question a new id.
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      items: [
        { ...textItem, id: 'text-new' },
        { ...file, id: 'file-new' },
      ],
    });
    returnToTab();
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveAttribute('id', expect.stringContaining('new'));
    });
    expect(screen.getByRole('textbox')).toHaveValue('My answer');
    expect(screen.getByText('work.pdf')).toBeInTheDocument();

    // A rewritten question can't be matched, so the answer is listed instead.
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      items: [{ ...textItem, id: 'text-rewritten', prompt: 'Why that sensor?' }],
    });
    returnToTab();
    await screen.findByText('Your teacher changed the questions');
    expect(screen.getByText('My answer', { selector: 'li' })).toBeInTheDocument();
    expect(screen.getByText('work.pdf', { selector: 'li' })).toBeInTheDocument();
  });

  it.each([
    ['removed', new ApiError(404, 'Gone'), /no longer available/],
    ['closed', new ApiError(403, 'Ended'), /Access to this course has ended/],
  ])('stays when the assignment is %s', async (_name, error, message) => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [textItem] });
    const user = userEvent.setup();
    renderDetail();
    await user.type(await screen.findByRole('textbox'), 'My answer');

    mockedFetchDetail.mockRejectedValue(error);
    returnToTab();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('My answer');
  });

  it('stays when it was submitted from another tab', async () => {
    mockedFetchDetail.mockResolvedValue({ ...detail, items: [textItem] });
    const user = userEvent.setup();
    renderDetail();
    await user.type(await screen.findByRole('textbox'), 'My answer');

    mockedFetchDetail.mockResolvedValue({
      ...detail,
      items: [textItem],
      canSubmit: false,
      submission: sent({ answers: [textAnswer] }),
    });
    returnToTab();

    expect(await screen.findByText(/already submitted/)).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('My answer');
  });
});
