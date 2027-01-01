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
    displayName: 'Robotics · 8A',
    course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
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
  it('names the tab after the open student and the assignment', async () => {
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await waitFor(() => {
      expect(document.title).toBe('Aarav Mehta · Robotics review · STEAMX LMS');
    });
  });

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
    await user.click(await screen.findByRole('radio', { name: '4' }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    mockedFetchRoster.mockResolvedValue([gradedRow, toGradeRow]);
    await user.click(screen.getByRole('button', { name: 'Return and next' }));

    expect(await screen.findByRole('heading', { name: 'Kabir Shah' })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Grade returned to Aarav Mehta');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Nobody is left to grade after this student, so the page stays.
    await user.click(await screen.findByRole('radio', { name: '3' }));
    await user.click(screen.getByRole('button', { name: 'Return grade' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenLastCalledWith('Grade returned to Kabir Shah');
    });
    expect(screen.getByRole('heading', { name: 'Kabir Shah' })).toBeInTheDocument();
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

  it('opens a submitted file in a tab made during the click, so phones do not block it', async () => {
    const user = userEvent.setup();
    const tab = { opener: window, location: { href: '' }, close: vi.fn() };
    openMock.mockReturnValue(tab);
    let sendUrl: ((file: { url: string; expiresAt: string }) => void) | undefined;
    mockedFetchDownload.mockImplementation(
      () =>
        new Promise((resolve) => {
          sendUrl = resolve;
        }),
    );
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Open diagram.pdf' }));
    expect(openMock).toHaveBeenCalledWith('about:blank', '_blank');
    expect(tab.opener).toBeNull();

    sendUrl?.({ url: 'https://files.test/diagram.pdf', expiresAt: '2026-12-20T12:00:00.000Z' });
    await waitFor(() => {
      expect(tab.location.href).toBe('https://files.test/diagram.pdf');
    });
    expect(openMock).toHaveBeenCalledTimes(1);
  });

  it('closes the empty tab and shows an error when the file cannot be opened', async () => {
    const user = userEvent.setup();
    const tab = { opener: window, location: { href: '' }, close: vi.fn() };
    openMock.mockReturnValue(tab);
    mockedFetchDownload.mockRejectedValue(new ApiError(404, 'Not found', { code: 'NOT_FOUND' }));
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Open diagram.pdf' }));
    expect(await screen.findByText('This file could not be found.')).toBeInTheDocument();
    expect(tab.close).toHaveBeenCalled();
  });

  it('warns before leaving with a grade that was not returned, and keeps the draft', async () => {
    const user = userEvent.setup();
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.type(await screen.findByLabelText('Overall feedback (optional)'), 'Half written');
    await user.click(screen.getByRole('link', { name: 'Robotics review' }));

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

  it('keeps the returned grade when editing is cancelled', async () => {
    const user = userEvent.setup();
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Edit grade' }));
    await user.type(screen.getByLabelText('Overall feedback (optional)'), ' More.');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('Clear explanation.')).toBeInTheDocument();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect(mockedGradeSubmission).not.toHaveBeenCalled();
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
});
