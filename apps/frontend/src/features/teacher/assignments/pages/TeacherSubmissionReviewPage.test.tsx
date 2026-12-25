import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchAssignmentDefaults } from '@/features/assignments/api/api';
import {
  fetchAllTeacherSubmissions,
  fetchDeliveryAssignment,
  fetchTeacherSubmission,
  fetchTeacherSubmissionFileDownload,
  fetchTeacherSubmissions,
  gradeTeacherSubmission,
} from '../api/api';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import type { DeliveryAssignmentDetail, TeacherSubmissionDetail } from '../model/types';
import { TeacherSubmissionRosterPage } from './TeacherSubmissionRosterPage';
import { formatSubmissionFileSize } from '../submission-file-size';

vi.mock('../api/api', () => ({
  fetchAllTeacherSubmissions: vi.fn(),
  fetchDeliveryAssignment: vi.fn(),
  fetchTeacherSubmissions: vi.fn(),
  fetchTeacherSubmission: vi.fn(),
  fetchTeacherSubmissionFileDownload: vi.fn(),
  gradeTeacherSubmission: vi.fn(),
}));
vi.mock('@/features/assignments/api/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/assignments/api/api')>()),
  fetchAssignmentDefaults: vi.fn(),
}));

const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);
const mockedFetchAllSubmissions = vi.mocked(fetchAllTeacherSubmissions);
const mockedFetchDefaults = vi.mocked(fetchAssignmentDefaults);
const mockedFetchRoster = vi.mocked(fetchTeacherSubmissions);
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
  allowResubmission: true,
  hasRubric: false,
  itemCount: 3,
  submissionCount: 3,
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
        { id: 'option-1', position: 1, text: 'Motor' },
        { id: 'option-2', position: 2, text: 'Wheel' },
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
      allowedTypes: ['PDF', 'IMAGE', 'PRESENTATION'],
    },
    feedback: { maxLength: 500 },
  },
};

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <TestRouter initialEntries={[path]}>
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
}

beforeEach(() => {
  mockedFetchDefaults.mockReset();
  mockedFetchDefaults.mockResolvedValue(assignmentDefaults);
  mockedFetchAssignment.mockReset();
  mockedFetchAssignment.mockResolvedValue(assignment);
  mockedFetchAllSubmissions.mockReset();
  mockedFetchAllSubmissions.mockResolvedValue([
    {
      studentId: 'student-1',
      name: 'Aarav Mehta',
      steamxId: 'SX-101',
      submissionId: 'submission-1',
      state: 'GRADED',
      submittedAt: '2026-12-19T10:15:00.000Z',
      isLate: true,
      grade: { percent: 90, level: 'A', letter: 'A' },
    },
  ]);
  mockedFetchRoster.mockReset();
  const gradedRow = {
    studentId: 'student-1',
    name: 'Aarav Mehta',
    steamxId: 'SX-101',
    submissionId: 'submission-1',
    state: 'GRADED' as const,
    submittedAt: '2026-12-19T10:15:00.000Z',
    isLate: true,
    grade: { percent: 90, level: 'A', letter: 'A' },
  };
  const notSubmittedRow = {
    studentId: 'student-2',
    name: 'Diya Kapoor',
    steamxId: 'SX-102',
    submissionId: null,
    state: 'NOT_SUBMITTED' as const,
    submittedAt: null,
    isLate: false,
    grade: null,
  };
  mockedFetchRoster.mockImplementation((_deliveryId, _assignmentId, params) => {
    if (params.state === 'SUBMITTED') {
      return Promise.resolve({ items: [], page: params.page, limit: params.limit, total: 0 });
    }
    if (params.state === 'GRADED') {
      return Promise.resolve({
        items: [gradedRow],
        page: params.page,
        limit: params.limit,
        total: 1,
      });
    }
    if (params.state === 'NOT_SUBMITTED') {
      return Promise.resolve({
        items: [notSubmittedRow],
        page: params.page,
        limit: params.limit,
        total: 1,
      });
    }
    return Promise.resolve({
      items: [gradedRow, notSubmittedRow],
      page: params.page,
      limit: params.limit,
      total: 2,
    });
  });
  mockedFetchDetail.mockReset();
  mockedFetchDetail.mockResolvedValue(detail);
  mockedFetchDownload.mockReset();
  mockedGradeSubmission.mockReset();
  openMock.mockReset();
  vi.stubGlobal('open', openMock);
});

describe('Teacher submission review', () => {
  it('renders the roster, late status, not-submitted state, and navigates to detail', async () => {
    const user = userEvent.setup();
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));

    expect(await screen.findByText('Aarav Mehta')).toBeInTheDocument();
    expect(screen.getByText('Diya Kapoor')).toBeInTheDocument();
    expect(screen.getAllByText('Late').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not submitted').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Not submitted' }));
    await waitFor(() => {
      expect(mockedFetchRoster).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        expect.objectContaining({ page: 1, limit: 20, state: 'NOT_SUBMITTED' }),
      );
    });

    await user.click(screen.getByRole('button', { name: 'To grade' }));
    await waitFor(() => {
      expect(mockedFetchRoster).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        expect.objectContaining({ page: 1, limit: 20, state: 'SUBMITTED' }),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Graded' }));
    await waitFor(() => {
      expect(mockedFetchRoster).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        expect.objectContaining({ page: 1, limit: 20, state: 'GRADED' }),
      );
    });

    await user.click(screen.getByRole('link', { name: /Aarav Mehta/ }));
    expect(await screen.findByRole('heading', { name: 'Aarav Mehta' })).toBeInTheDocument();
  });

  it('renders text and choice answers, unknown item answers safely, and file metadata', async () => {
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const textAnswer = await screen.findByText(/The sensor detects distance/);
    expect(textAnswer).toBeInTheDocument();
    expect(textAnswer).toHaveClass('bg-teal-50');
    expect(screen.getByText('Motor')).toBeInTheDocument();
    expect(screen.getByText('diagram.pdf')).toBeInTheDocument();
    expect(screen.getByText(/application\/pdf.*1\.5 KB/)).toBeInTheDocument();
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

    expect(await screen.findByLabelText('Score: level 4')).toHaveTextContent('Level 4');
    expect(screen.getByLabelText('Score: level 3-')).toHaveTextContent('Level 3-');
  });

  it('uses the shared searchable dropdown for overall grade levels', async () => {
    const user = userEvent.setup();
    mockedFetchDefaults.mockResolvedValue({
      ...assignmentDefaults,
      gradeLevels: [{ code: '4', letter: 'A' }],
    });
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const gradeLevel = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(gradeLevel);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '4' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '4+' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: '4' }));
    expect(gradeLevel).toHaveValue('4');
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

    const level = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(level);
    await user.click(screen.getByRole('option', { name: '4' }));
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
      await screen.findByText('Select a grade level for every rubric item.'),
    ).toBeInTheDocument();
    expect(mockedGradeSubmission).not.toHaveBeenCalled();

    for (const [index, category] of rubric.entries()) {
      const select = screen.getByRole('combobox', { name: `Grade level for ${category.name}` });
      await user.click(select);
      await user.click(screen.getByRole('option', { name: ['4+', '4', '3', '2-'][index] }));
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
    const level = screen.getByRole('combobox', { name: 'Overall grade level' });
    await user.click(level);
    await user.click(screen.getByRole('option', { name: '3' }));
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
    expect(screen.queryByRole('combobox', { name: 'Overall grade level' })).not.toBeInTheDocument();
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

    expect(
      await screen.findByRole('combobox', { name: 'Grade level for Understanding' }),
    ).toBeVisible();
    expect(screen.queryByText('Auto-graded')).not.toBeInTheDocument();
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

    const level = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(level);
    await user.click(screen.getByRole('option', { name: '3' }));
    await user.click(screen.getByRole('button', { name: 'Return grade' }));

    expect(
      await screen.findByText(
        'This submission changed while you were grading. It has been refreshed; review it before grading again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('combobox', { name: 'Overall grade level' })).toHaveValue('4-');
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

    const level = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(level);
    await user.click(screen.getByRole('option', { name: '4' }));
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

    const level = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(level);
    await user.click(screen.getByRole('option', { name: '4' }));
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

  it('searches students in the submission roster', async () => {
    const user = userEvent.setup();
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const search = await screen.findByRole('searchbox', { name: 'Search students' });
    await user.type(search, 'Aarav');
    await waitFor(() => {
      expect(mockedFetchRoster).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        expect.objectContaining({ q: 'Aarav', page: 1 }),
      );
    });
  });

  it('navigates between submitted students from the selected-student header', async () => {
    const user = userEvent.setup();
    mockedFetchRoster.mockResolvedValue({
      items: [
        {
          studentId: 'student-1',
          name: 'Aarav Mehta',
          steamxId: 'SX-101',
          submissionId: 'submission-1',
          state: 'GRADED',
          submittedAt: '2026-12-19T10:15:00.000Z',
          isLate: false,
          grade: { percent: 90, level: 'A', letter: 'A' },
        },
        {
          studentId: 'student-3',
          name: 'Kabir Shah',
          steamxId: 'SX-103',
          submissionId: 'submission-2',
          state: 'SUBMITTED',
          submittedAt: '2026-12-19T11:15:00.000Z',
          isLate: false,
          grade: null,
        },
      ],
      page: 1,
      limit: 20,
      total: 2,
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByText('1 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next student' }));
    await waitFor(() => {
      expect(mockedFetchDetail).toHaveBeenCalledWith('delivery-1', 'assignment-1', 'submission-2');
    });
  });

  it('requests a fresh authorized download and handles unauthorized and expired links', async () => {
    const user = userEvent.setup();
    mockedFetchDownload
      .mockResolvedValueOnce({
        url: 'https://download.example/file',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      })
      .mockResolvedValueOnce({
        url: 'https://download.example/expired',
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      })
      .mockRejectedValueOnce(new ApiError(403, 'Forbidden', { code: 'FORBIDDEN' }));
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    await user.click(await screen.findByRole('button', { name: 'Download' }));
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

    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(
      await screen.findByText('The download link expired. Retry to request a fresh link.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(
      await screen.findByText('You are not authorized to download this file.'),
    ).toBeInTheDocument();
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

  it('renders empty and retryable roster states without stale rows', async () => {
    mockedFetchRoster.mockResolvedValue({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
    });
    const empty = renderAt(
      PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'),
    );
    expect(
      await screen.findByText('No students have submissions or assignment enrollments.'),
    ).toBeInTheDocument();
    empty.unmount();

    mockedFetchRoster.mockRejectedValueOnce(new Error('network failure'));
    mockedFetchRoster.mockResolvedValue({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
    });
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('No students have submissions or assignment enrollments.'),
    ).toBeInTheDocument();
  });

  it('supports roster pagination and does not link missing submissions', async () => {
    mockedFetchRoster.mockResolvedValue({
      items: [
        {
          studentId: 'student-1',
          name: 'Aarav Mehta',
          steamxId: 'SX-101',
          submissionId: null,
          state: 'NOT_SUBMITTED',
          submittedAt: null,
          isLate: false,
          grade: null,
        },
      ],
      page: 1,
      limit: 20,
      total: 21,
    });
    const user = userEvent.setup();
    renderAt(PATHS.teacher.deliveryAssignmentSubmissions('delivery-1', 'assignment-1'));

    expect(await screen.findByText('Aarav Mehta')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Aarav Mehta/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mockedFetchRoster).toHaveBeenCalledWith(
        'delivery-1',
        'assignment-1',
        expect.objectContaining({ page: 2, limit: 20 }),
      );
    });
  });

  it('does not claim a submitted or graded state when backend grade data is missing', async () => {
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: {
        ...detail.submission,
        state: 'SUBMITTED',
        isLate: false,
        grade: null,
        submittedAt: '',
      },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    expect(await screen.findByRole('heading', { name: 'Aarav Mehta' })).toBeInTheDocument();
    expect(screen.getAllByText('To grade').length).toBeGreaterThan(0);
    expect(screen.queryByText('Auto-graded')).not.toBeInTheDocument();
    expect(screen.queryByText(/Grade returned/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    expect(screen.queryByText(/Draft saved/)).not.toBeInTheDocument();
  });

  it('formats file metadata and rejects missing or invalid file sizes', () => {
    expect(formatSubmissionFileSize(512)).toBe('512 B');
    expect(formatSubmissionFileSize(1536)).toBe('1.5 KB');
    expect(formatSubmissionFileSize(-1)).toBe('Unknown size');
  });
});
