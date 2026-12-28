import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchDelivery } from '@/features/deliveries/api/api';
import type { Delivery } from '@/features/deliveries/model/types';
import { fetchAssignmentDefaults } from '@/features/assignments/api/api';
import {
  fetchAllTeacherSubmissions,
  fetchDeliveryAssignment,
  fetchTeacherSubmission,
  fetchTeacherSubmissionFileDownload,
  gradeTeacherSubmission,
  updateDeliveryAssignment,
} from '../api/api';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import type {
  DeliveryAssignmentDetail,
  TeacherSubmissionDetail,
  TeacherSubmissionListItem,
} from '../model/types';
import { TeacherSubmissionRosterPage } from './TeacherSubmissionRosterPage';
import { formatSubmissionFileSize } from '../submission-file-size';

vi.mock('../api/api', () => ({
  fetchAllTeacherSubmissions: vi.fn(),
  fetchDeliveryAssignment: vi.fn(),
  fetchTeacherSubmission: vi.fn(),
  fetchTeacherSubmissionFileDownload: vi.fn(),
  gradeTeacherSubmission: vi.fn(),
  updateDeliveryAssignment: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/deliveries/api/api', () => ({ fetchDelivery: vi.fn() }));
vi.mock('@/features/assignments/api/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/assignments/api/api')>()),
  fetchAssignmentDefaults: vi.fn(),
}));

const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);
const mockedFetchRoster = vi.mocked(fetchAllTeacherSubmissions);
const mockedFetchDefaults = vi.mocked(fetchAssignmentDefaults);
const mockedFetchDetail = vi.mocked(fetchTeacherSubmission);
const mockedFetchDownload = vi.mocked(fetchTeacherSubmissionFileDownload);
const mockedGradeSubmission = vi.mocked(gradeTeacherSubmission);
const openMock = vi.fn();

const assignment: DeliveryAssignmentDetail = {
  id: 'assignment-1',
  title: 'Robotics review',
  status: 'PUBLISHED',
  dueAt: '2026-12-20T10:00:00.000Z',
  moduleId: null,
  lessonId: null,
  anchorReleased: true,
  sourceTemplateId: null,
  allowResubmission: true,
  hasRubric: false,
  itemCount: 3,
  submissionCount: 3,
  submittedCount: 3,
  gradedCount: 1,
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  description: null,
  rubric: null,
  items: [
    {
      id: 'text-1',
      position: 1,
      type: 'TEXT',
      prompt: 'Explain the sensor.',
      config: { maxLength: 500 },
      options: [],
    },
    {
      id: 'choice-1',
      position: 2,
      type: 'SINGLE_CHOICE',
      prompt: 'Choose the motor part.',
      config: null,
      options: [
        { id: 'option-1', position: 1, text: 'Motor', isCorrect: false },
        { id: 'option-2', position: 2, text: 'Wheel', isCorrect: true },
      ],
    },
    {
      id: 'unknown-1',
      position: 3,
      type: 'FILE_UPLOAD',
      prompt: 'Submit a diagram.',
      config: null,
      options: [],
    },
  ],
  contentEditable: true,
};

const detail: TeacherSubmissionDetail = {
  student: { id: 'student-1', name: 'Aarav Mehta', steamxId: 'SX-101' },
  assignment: {
    id: 'assignment-1',
    title: 'Robotics review',
    dueAt: '2026-12-20T10:00:00.000Z',
    rubric: null,
    items: assignment.items,
  },
  submission: {
    id: 'submission-1',
    state: 'GRADED',
    submittedAt: '2026-12-19T10:15:00.000Z',
    isLate: true,
    answers: [
      {
        itemId: 'text-1',
        answerText: 'The sensor detects distance.\nIt sends the value to the motor.',
        selectedOptionId: null,
      },
      { itemId: 'choice-1', answerText: null, selectedOptionId: 'option-1' },
      { itemId: 'missing-1', answerText: 'Unknown item answer', selectedOptionId: null },
    ],
    files: [
      {
        id: 'file-1',
        itemId: 'unknown-1',
        filename: 'diagram.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1536,
      },
    ],
    grade: {
      percent: 90,
      level: 'A',
      letter: 'A',
      rubricLevels: null,
      feedback: 'Clear explanation.',
      gradedAt: '2026-12-20T11:00:00.000Z',
      gradedBy: { id: 'teacher-1', name: 'Khushi' },
    },
  },
};

const assignmentDefaults: AssignmentDefaults = {
  rubric: {
    size: 4,
    categories: [
      { name: 'Understanding', description: null },
      { name: 'Application', description: null },
      { name: 'Communication', description: null },
      { name: 'Critical thinking', description: null },
    ],
  },
  gradeLevels: [
    { code: '4+', letter: 'A+' },
    { code: '4', letter: 'A' },
    { code: '4-', letter: 'A-' },
    { code: '3+', letter: 'B+' },
    { code: '3', letter: 'B' },
    { code: '3-', letter: 'B-' },
    { code: '2+', letter: 'C+' },
    { code: '2', letter: 'C' },
    { code: '2-', letter: 'C-' },
    { code: '1+', letter: 'D+' },
    { code: '1', letter: 'D' },
    { code: '1-', letter: 'D-' },
    { code: 'R', letter: 'F' },
  ],
  limits: {
    titleMaxLength: 200,
    descriptionMaxLength: 2000,
    maxItems: 50,
    promptMaxLength: 5000,
    options: { min: 2, max: 6, textMaxLength: 500 },
    rubric: { nameMaxLength: 60, descriptionMaxLength: 500 },
    text: { maxLength: 20000 },
    fileUpload: {
      minFiles: 1,
      maxFiles: 5,
      minSizeMb: 1,
      maxSizeMb: 25,
      allowedTypes: ['PDF', 'IMAGE'],
    },
    feedback: { maxLength: 500 },
  },
};

function renderAt(path: string, state?: { from: string }) {
  const { pathname, search } = new URL(path, 'http://localhost');
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <TestRouter initialEntries={[{ pathname, search, state }]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route
            path="/steamx/teacher/deliveries/:id/assignments/:assignmentId/submissions"
            element={<TeacherSubmissionRosterPage />}
          />
          <Route
            path="/steamx/teacher/deliveries/:id/assignments/:assignmentId/submissions/:submissionId"
            element={<TeacherSubmissionRosterPage />}
          />
        </Routes>
      </QueryClientProvider>
    </TestRouter>,
  );
  return { ...view, queryClient };
}

const gradedRow: TeacherSubmissionListItem = {
  studentId: 'student-1',
  name: 'Aarav Mehta',
  steamxId: 'SX-101',
  submissionId: 'submission-1',
  state: 'GRADED',
  submittedAt: '2026-12-19T10:15:00.000Z',
  isLate: true,
  grade: { percent: 90, level: 'A', letter: 'A' },
};
const missingRow: TeacherSubmissionListItem = {
  studentId: 'student-2',
  name: 'Diya Kapoor',
  steamxId: 'SX-102',
  submissionId: null,
  state: 'NOT_SUBMITTED',
  submittedAt: null,
  isLate: true,
  grade: null,
};
const toGradeRow: TeacherSubmissionListItem = {
  ...gradedRow,
  studentId: 'student-3',
  name: 'Kabir Shah',
  steamxId: 'SX-103',
  submissionId: 'submission-2',
  state: 'SUBMITTED',
  isLate: false,
  grade: null,
};

beforeEach(() => {
  vi.mocked(toast.success).mockReset();
  vi.mocked(fetchDelivery).mockResolvedValue({
    id: 'delivery-1',
    status: 'ACTIVE',
    subscriptionActive: true,
  } as Delivery);
  mockedFetchDefaults.mockReset();
  mockedFetchDefaults.mockResolvedValue(assignmentDefaults);
  mockedFetchAssignment.mockReset();
  mockedFetchAssignment.mockResolvedValue(assignment);
  mockedFetchRoster.mockReset();
  mockedFetchRoster.mockResolvedValue([gradedRow, missingRow]);
  mockedFetchDetail.mockReset();
  mockedFetchDetail.mockResolvedValue(detail);
  mockedFetchDownload.mockReset();
  mockedGradeSubmission.mockReset();
  openMock.mockReset();
  vi.stubGlobal('open', openMock);
});

describe('Teacher submission review', () => {
  it('warns that a resubmission deletes grades, and turns it off from here', async () => {
    const user = userEvent.setup();
    vi.mocked(updateDeliveryAssignment).mockResolvedValue(assignment);
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));
    expect(await screen.findByText('Students can still resubmit')).toBeInTheDocument();

    mockedFetchAssignment.mockResolvedValue({ ...assignment, allowResubmission: false });
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(updateDeliveryAssignment).toHaveBeenCalledWith('delivery-1', 'assignment-1', {
      allowResubmission: false,
    });
    await waitFor(() => {
      expect(screen.queryByText('Students can still resubmit')).not.toBeInTheDocument();
    });
  });

  it('does not warn about resubmission on a quiz, which is graded automatically', async () => {
    mockedFetchAssignment.mockResolvedValue({
      ...assignment,
      items: assignment.items.filter(({ type }) => type === 'SINGLE_CHOICE'),
    });
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));
    expect(await screen.findByRole('heading', { name: 'Aarav Mehta' })).toBeInTheDocument();
    expect(await screen.findByText(/Robotics review/)).toBeInTheDocument();
    expect(screen.queryByText('Students can still resubmit')).not.toBeInTheDocument();
  });

  it('lists the class with grades, missing work and counts, and opens the first submission', async () => {
    const user = userEvent.setup();
    mockedFetchRoster.mockResolvedValue([gradedRow, missingRow, toGradeRow]);
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));

    expect(await screen.findByRole('heading', { name: 'Aarav Mehta' })).toBeInTheDocument();
    const list = screen.getByRole('complementary', { name: 'Student submissions' });
    expect(within(list).getByText('Missing')).toBeInTheDocument();
    expect(within(list).getByText('SX-102')).toBeInTheDocument();
    expect(within(list).getByText('A (A, 90%)')).toBeInTheDocument();
    expect(within(list).queryByRole('link', { name: /Diya Kapoor/ })).not.toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'To grade (1)' }));
    expect(within(list).queryByText('Diya Kapoor')).not.toBeInTheDocument();
    expect(within(list).getByRole('link', { name: /Kabir Shah/ })).toHaveAttribute(
      'href',
      expect.stringContaining('submissions/submission-2?state=SUBMITTED'),
    );
    expect(mockedFetchRoster).toHaveBeenCalledTimes(1);
  });

  it('goes back to the student page or dashboard it was opened from, else to the assignment', async () => {
    const path = PATHS.teacher.teacherSubmissionDetail(
      'delivery-1',
      'assignment-1',
      'submission-1',
    );
    const studentPage = PATHS.teacher.deliveryStudent('delivery-1', 'student-1');
    const { unmount } = renderAt(path, { from: studentPage });
    expect(await screen.findByRole('link', { name: 'Back to student page' })).toHaveAttribute(
      'href',
      studentPage,
    );
    unmount();

    const dashboard = `${PATHS.teacher.dashboard}?work=past`;
    const fromDashboard = renderAt(path, { from: dashboard });
    expect(await screen.findByRole('link', { name: 'Back to dashboard' })).toHaveAttribute(
      'href',
      dashboard,
    );
    fromDashboard.unmount();

    renderAt(path);
    expect(await screen.findByRole('link', { name: 'Back to assignment' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment('delivery-1', 'assignment-1'),
    );
  });

  it('starts with the first student to grade when opened from "Grade 2"', async () => {
    mockedFetchRoster.mockResolvedValue([gradedRow, missingRow, toGradeRow]);
    renderAt(
      `${PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1')}?state=SUBMITTED`,
    );
    await waitFor(() => {
      expect(mockedFetchDetail).toHaveBeenCalledWith('delivery-1', 'assignment-1', 'submission-2');
    });
    expect(mockedFetchDetail).toHaveBeenCalledTimes(1);
  });

  it('returns the grade and opens the next student to grade', async () => {
    const user = userEvent.setup();
    const ungraded = {
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED' as const, grade: null },
    };
    mockedFetchRoster.mockResolvedValue([
      { ...toGradeRow, name: 'Aarav Mehta', studentId: 'student-1', submissionId: 'submission-1' },
      toGradeRow,
    ]);
    mockedFetchDetail.mockImplementation((_delivery, _assignment, id) =>
      Promise.resolve(
        id === 'submission-1'
          ? ungraded
          : { ...ungraded, student: { id: 'student-3', name: 'Kabir Shah', steamxId: 'SX-103' } },
      ),
    );
    mockedGradeSubmission.mockResolvedValue(detail);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByText('Not graded yet')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '4' }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    mockedFetchRoster.mockResolvedValue([gradedRow, toGradeRow]);
    await user.click(screen.getByRole('button', { name: 'Return and next' }));

    expect(await screen.findByRole('heading', { name: 'Kabir Shah' })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Grade returned to Aarav Mehta');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Nobody is left to grade after this student, so the page stays.
    await user.click(screen.getByRole('radio', { name: '3' }));
    await user.click(screen.getByRole('button', { name: 'Return grade' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenLastCalledWith('Grade returned to Kabir Shah');
    });
    expect(screen.getByRole('heading', { name: 'Kabir Shah' })).toBeInTheDocument();
  });

  it('renders text and choice answers, unknown item answers safely, and file metadata', async () => {
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const textAnswer = await screen.findByText(/The sensor detects distance/);
    expect(textAnswer).toBeInTheDocument();
    expect(textAnswer).toHaveClass('bg-teal-50');
    expect(screen.getByText('Motor')).toBeInTheDocument();
    expect(await screen.findByText('Wrong')).toBeInTheDocument();
    expect(screen.getByText('Correct answer: Wheel')).toBeInTheDocument();
    expect(screen.getByText('diagram.pdf')).toBeInTheDocument();
    const question = screen.getAllByRole('article')[2];
    expect(within(question).getByText('diagram.pdf')).toBeInTheDocument();
    expect(within(question).getByText('1.5 KB')).toBeInTheDocument();
    expect(screen.queryByText('Unknown item answer')).not.toBeInTheDocument();
  });

  it('shows backend-provided rubric levels beside each rubric criterion', async () => {
    const grade = detail.submission.grade;
    if (!grade) throw new Error('Expected the review fixture to include a grade.');
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      assignment: {
        ...detail.assignment,
        rubric: [
          { name: 'Understanding', description: 'Explains the concept.' },
          { name: 'Clarity', description: 'Communicates clearly.' },
        ],
      },
      submission: {
        ...detail.submission,
        grade: {
          ...grade,
          rubricLevels: ['4', '3-'],
        },
      },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const understanding = await screen.findByRole('group', { name: /Understanding/ });
    expect(await within(understanding).findByText('4 (A)')).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: /Clarity/ })).getByRole('radio', { name: '3-' }),
    ).toBeChecked();
  });

  it('submits an overall grade with the exact submittedAt and trimmed feedback', async () => {
    const user = userEvent.setup();
    const submittedAt = '2026-12-19T10:15:00+05:30';
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', submittedAt, grade: null },
    });
    mockedGradeSubmission.mockResolvedValue(detail);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('radio', { name: '4' }));
    const feedback = screen.getByLabelText('Overall feedback (optional)');
    expect(feedback).toHaveAttribute('maxLength', '500');
    await user.type(feedback, '  Clear reasoning.  ');
    await user.click(screen.getByRole('button', { name: 'Return grade' }));

    await waitFor(() => {
      expect(mockedGradeSubmission).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        'submission-1',
        { submittedAt, level: '4', feedback: 'Clear reasoning.' },
      );
    });
  });

  it('validates missing rubric scores and submits one level for each of four categories', async () => {
    const user = userEvent.setup();
    const rubric = assignmentDefaults.rubric.categories;
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      assignment: { ...detail.assignment, rubric },
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    mockedGradeSubmission.mockResolvedValue(detail);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const submit = await screen.findByRole('button', { name: 'Return grade' });
    await user.click(submit);
    expect(
      await screen.findByText('Select a level for every rubric category.'),
    ).toBeInTheDocument();
    expect(mockedGradeSubmission).not.toHaveBeenCalled();

    for (const [index, category] of rubric.entries()) {
      const picker = screen.getByRole('group', { name: category.name });
      await user.click(within(picker).getByRole('radio', { name: ['4+', '4', '3', '2-'][index] }));
    }
    await user.click(submit);

    await waitFor(() => {
      expect(mockedGradeSubmission).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        'submission-1',
        {
          submittedAt: detail.submission.submittedAt,
          rubricLevels: ['4+', '4', '3', '2-'],
          feedback: null,
        },
      );
    });
  });

  it('warns before leaving with a grade that was not returned, and keeps the draft', async () => {
    const user = userEvent.setup();
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.type(await screen.findByLabelText('Overall feedback (optional)'), 'Half written');
    await user.click(screen.getByRole('link', { name: 'Back to assignment' }));

    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('Overall feedback (optional)')).toHaveValue('Half written');
  });

  it('allows an existing manual grade to be edited and replaced', async () => {
    const user = userEvent.setup();
    const grade = detail.submission.grade;
    if (!grade) throw new Error('Expected the review fixture to include a grade.');
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: {
        ...detail.submission,
        grade: { ...grade, level: '4', rubricLevels: null },
      },
    });
    mockedGradeSubmission.mockResolvedValue(detail);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Edit grade' }));
    await user.click(screen.getByRole('radio', { name: '3' }));
    const feedback = screen.getByLabelText('Overall feedback (optional)');
    await user.clear(feedback);
    await user.type(feedback, 'Updated feedback');
    await user.click(screen.getByRole('button', { name: 'Update grade' }));

    await waitFor(() => {
      expect(mockedGradeSubmission).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        'submission-1',
        {
          submittedAt: detail.submission.submittedAt,
          level: '3',
          feedback: 'Updated feedback',
        },
      );
    });
  });

  it('keeps auto-graded multiple-choice scores read-only', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      assignment: {
        ...detail.assignment,
        items: [assignment.items[1]],
      },
      submission: { ...detail.submission, grade: detail.submission.grade },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByText('Auto-graded')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit grade' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Return grade' })).not.toBeInTheDocument();
    expect(mockedGradeSubmission).not.toHaveBeenCalled();
  });

  it('uses rubric grading rather than automatic MCQ grading when a rubric is present', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      assignment: {
        ...detail.assignment,
        rubric: assignmentDefaults.rubric.categories,
        items: [assignment.items[1]],
      },
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByRole('group', { name: 'Understanding' })).toBeVisible();
    expect(screen.queryByText('Auto-graded')).not.toBeInTheDocument();
  });

  it('keeps typed feedback when a background reload fails', async () => {
    const user = userEvent.setup();
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    const { queryClient } = renderAt(
      PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'),
    );
    await user.type(await screen.findByRole('textbox', { name: /feedback/i }), 'Good start.');

    mockedFetchDetail.mockRejectedValue(new ApiError(0, 'Offline'));
    await act(async () => {
      await queryClient.refetchQueries();
      // React Query tells the page about the failure on the next tick.
      await new Promise((resolve) => setTimeout(resolve));
    });

    expect(screen.getByRole('textbox', { name: /feedback/i })).toHaveValue('Good start.');
  });

  it('refetches changed submissions without retrying and tells the teacher to review', async () => {
    const user = userEvent.setup();
    const initial = {
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED' as const, grade: null },
    };
    const grade = detail.submission.grade;
    if (!grade) throw new Error('Expected the review fixture to include a grade.');
    const refreshed = {
      ...detail,
      submission: {
        ...detail.submission,
        grade: { ...grade, level: '4-', percent: 80 },
      },
    };
    mockedFetchDetail.mockResolvedValueOnce(initial).mockResolvedValueOnce(refreshed);
    mockedGradeSubmission.mockRejectedValueOnce(
      new ApiError(409, 'Submission changed', { code: 'SUBMISSION_CHANGED' }),
    );
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('radio', { name: '3' }));
    await user.type(screen.getByRole('textbox', { name: /feedback/i }), 'Good start.');
    await user.click(screen.getByRole('button', { name: 'Return grade' }));

    expect(
      await screen.findByText(
        'This submission changed while you were grading. It has been refreshed; review it before grading again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: '4-' })).toBeChecked();
    // The level was for the old answers, but the written feedback stays.
    expect(screen.getByRole('textbox', { name: /feedback/i })).toHaveValue('Good start.');
    expect(mockedFetchDetail).toHaveBeenCalledTimes(2);
    expect(mockedGradeSubmission).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'validation',
      new ApiError(400, 'Invalid grade', {
        code: 'VALIDATION_ERROR',
        details: [{ field: 'feedback', errors: ['Feedback is too long.'] }],
      }),
      'Feedback is too long.',
    ],
    [
      'permission',
      new ApiError(403, 'Forbidden', { code: 'FORBIDDEN' }),
      "You don't have access to this.",
    ],
    [
      'grade conflict',
      new ApiError(409, 'Automatic grade', { code: 'ASSIGNMENT_AUTO_GRADED' }),
      'Multiple-choice assignments are auto-graded and cannot be graded manually.',
    ],
    [
      'API',
      new ApiError(500, 'Server error', { code: 'INTERNAL_ERROR' }),
      'Something went wrong on our side. Please try again, and contact support if it keeps happening.',
    ],
  ])('shows the shared error message for %s grading errors', async (_label, error, message) => {
    const user = userEvent.setup();
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    mockedGradeSubmission.mockRejectedValueOnce(error);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('radio', { name: '4' }));
    await user.click(screen.getByRole('button', { name: 'Return grade' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('prevents duplicate grading requests while a submission is pending', async () => {
    const user = userEvent.setup();
    let resolveGrade: ((value: TeacherSubmissionDetail) => void) | undefined;
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    mockedGradeSubmission.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGrade = resolve;
        }),
    );
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('radio', { name: '4' }));
    const submit = screen.getByRole('button', { name: 'Return grade' });
    await user.click(submit);
    expect(submit).toBeDisabled();
    await user.click(submit);
    expect(mockedGradeSubmission).toHaveBeenCalledTimes(1);

    resolveGrade?.(detail);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Returning…' })).toBeNull();
    });
  });

  it('searches by name or SteamX ID', async () => {
    const user = userEvent.setup();
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));
    const list = screen.getByRole('complementary', { name: 'Student submissions' });
    await within(list).findByText('Diya Kapoor');
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), 'sx-102');
    await waitFor(() => {
      expect(within(list).queryByText('Aarav Mehta')).not.toBeInTheDocument();
    });
    expect(within(list).getByText('Diya Kapoor')).toBeInTheDocument();
  });

  it('navigates between submitted students from the selected-student header', async () => {
    const user = userEvent.setup();
    mockedFetchRoster.mockResolvedValue([gradedRow, missingRow, toGradeRow]);
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByText('1 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next student' }));
    await waitFor(() => {
      expect(mockedFetchDetail).toHaveBeenCalledWith('delivery-1', 'assignment-1', 'submission-2');
    });
  });

  it('requests a fresh authorized download and explains a refused one', async () => {
    const user = userEvent.setup();
    mockedFetchDownload
      .mockResolvedValueOnce({
        url: 'https://download.example/file',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      })
      .mockRejectedValueOnce(new ApiError(403, 'Forbidden', { code: 'FORBIDDEN' }));
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Open diagram.pdf' }));
    expect(mockedFetchDownload).toHaveBeenCalledWith(
      'delivery-1',
      'assignment-1',
      'submission-1',
      'file-1',
    );
    expect(openMock).toHaveBeenCalledWith(
      'https://download.example/file',
      '_blank',
      'noopener,noreferrer',
    );

    await user.click(screen.getByRole('button', { name: 'Open diagram.pdf' }));
    expect(await screen.findByText("You don't have access to this file.")).toBeInTheDocument();
  });

  it('handles 404 and 403 submission detail states', async () => {
    mockedFetchDetail.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    const notFound = renderAt(
      PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'),
    );
    expect(await screen.findByText('Submission not found')).toBeInTheDocument();
    notFound.unmount();

    mockedFetchDetail.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));
    expect(await screen.findByText("You don't have access to this.")).toBeInTheDocument();
  });

  it('explains an empty class and offers retry after a failure', async () => {
    const user = userEvent.setup();
    mockedFetchRoster.mockRejectedValueOnce(new Error('network failure'));
    mockedFetchRoster.mockResolvedValue([]);
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No students enrolled yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to students' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryStudents('delivery-1'),
    );
  });

  it('says when everything is graded', async () => {
    renderAt(
      `${PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1')}?state=SUBMITTED`,
    );
    expect(await screen.findByText('All graded')).toBeInTheDocument();
  });

  it('formats file metadata and rejects missing or invalid file sizes', () => {
    expect(formatSubmissionFileSize(512)).toBe('512 B');
    expect(formatSubmissionFileSize(1536)).toBe('1.5 KB');
    expect(formatSubmissionFileSize(-1)).toBe('Unknown size');
  });
});
