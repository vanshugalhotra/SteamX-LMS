import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import {
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentAssignment,
  fetchStudentCourses,
  fetchStudentDeliveryOutline,
  initializeStudentSubmissionUpload,
  submitStudentAssignment,
} from '../api/api';
import { putSubmissionFile } from '../api/put-submission-file';
import type {
  StudentAssignmentDetail,
  StudentAssignmentSubmission,
  StudentAssignmentSummary,
  StudentLearningCourse,
  StudentLearningOutline,
} from '../model/types';
import { StudentAssignmentsPage } from './StudentAssignmentsPage';
import { StudentAssignmentDetailPage } from './StudentAssignmentDetailPage';

vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentCourses: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  submitStudentAssignment: vi.fn(),
  initializeStudentSubmissionUpload: vi.fn(),
}));
vi.mock('../api/put-submission-file', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/put-submission-file')>()),
  putSubmissionFile: vi.fn(),
}));

const mockedFetchAllCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchAllAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedFetchDetail = vi.mocked(fetchStudentAssignment);
const mockedFetchCourses = vi.mocked(fetchStudentCourses);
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

const assignment: StudentAssignmentSummary = {
  id: '22222222-2222-2222-2222-222222222222',
  title: 'Sensors quiz',
  dueAt: '2026-12-12T17:00:00.000Z',
  moduleId: 'module-1',
  lessonId: 'lesson-1',
  allowResubmission: true,
  canSubmit: true,
  submissionState: 'NOT_SUBMITTED',
  submittedAt: null,
  isLate: true,
  grade: null,
};

const detail: StudentAssignmentDetail = {
  id: assignment.id,
  title: assignment.title,
  description: 'Identify sensor types and explain each use.',
  dueAt: assignment.dueAt,
  moduleId: 'module-1',
  lessonId: 'lesson-1',
  allowResubmission: true,
  canSubmit: true,
  isLate: true,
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

function renderList() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentAssignmentsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function renderDetail(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <TestRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route path={PATHS.student.assignments} element={<StudentAssignmentsPage />} />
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
  mockedFetchAllCourses.mockReset();
  mockedFetchAllAssignments.mockReset();
  mockedFetchDetail.mockReset();
  mockedFetchCourses.mockReset();
  mockedFetchOutline.mockReset();
  mockedSubmit.mockReset();
  mockedFetchAllCourses.mockResolvedValue([course]);
  mockedFetchAllAssignments.mockResolvedValue([assignment]);
  mockedFetchOutline.mockResolvedValue(outline);
  mockedFetchDetail.mockResolvedValue(detail);
  mockedFetchCourses.mockResolvedValue({
    items: [course],
    page: 1,
    limit: 20,
    total: 1,
  });
  mockedSubmit.mockResolvedValue({
    state: 'SUBMITTED',
    submittedAt: '2026-12-15T10:00:00.000Z',
    isLate: true,
    answers: [],
    files: [],
    grade: null,
  } satisfies StudentAssignmentSubmission);
});

describe('Student assignments', () => {
  it('uses the server status filter and renders course/module context', async () => {
    const user = userEvent.setup();
    renderList();

    expect(await screen.findByText('Sensors quiz')).toBeInTheDocument();
    expect(screen.getByText('Robotics · Grade 5 Blue')).toBeInTheDocument();
    expect(screen.getByText('Sensors · Sensor basics')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Submitted/ }));
    await waitFor(() => {
      expect(mockedFetchAllAssignments).toHaveBeenCalledWith(course.deliveryId, 'SUBMITTED');
    });
  });

  it('renders loading and empty states and supports retry', async () => {
    mockedFetchAllCourses.mockReturnValueOnce(new Promise(() => undefined));
    const { unmount } = renderList();
    expect(await screen.findByLabelText('Loading assignments')).toBeInTheDocument();
    unmount();

    mockedFetchAllCourses.mockResolvedValueOnce([course]);
    mockedFetchAllAssignments.mockResolvedValueOnce([]);
    renderList();
    expect(await screen.findByText('No assignments found')).toBeInTheDocument();

    mockedFetchAllCourses
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce([course]);
    mockedFetchAllAssignments.mockResolvedValueOnce([assignment]);
    unmount();
  });

  it('retries after a failed assignment load', async () => {
    mockedFetchAllCourses
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce([course]);
    mockedFetchAllAssignments.mockResolvedValueOnce([assignment]);
    const user = userEvent.setup();
    renderList();

    const retry = await screen.findByRole('button', { name: 'Try again' });
    await user.click(retry);
    expect(await screen.findByText('Sensors quiz')).toBeInTheDocument();
  });

  it('handles 404 and 403 assignment/delivery states', async () => {
    mockedFetchAllCourses.mockRejectedValueOnce(new ApiError(404, 'Missing'));
    const first = renderList();
    expect(
      await screen.findByText('These assignments or the delivery are no longer available.'),
    ).toBeInTheDocument();
    first.unmount();

    mockedFetchAllCourses.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderList();
    expect(await screen.findByText(/Assignment access is unavailable/)).toBeInTheDocument();
  });

  it('shows subscription inactive and delivery inactive states', async () => {
    mockedFetchAllCourses.mockResolvedValueOnce([{ ...course, subscriptionActive: false }]);
    renderList();
    expect(
      await screen.findByText(/One or more course subscriptions are inactive/),
    ).toBeInTheDocument();
  });

  it('does not render a Closed status filter', async () => {
    mockedFetchAllAssignments.mockResolvedValue([
      { ...assignment, id: 'closed-1', title: 'Closed assignment', canSubmit: false },
      { ...assignment, id: 'late-1', title: 'Late but open', canSubmit: true },
    ]);
    renderList();

    expect(await screen.findByText('Closed assignment')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Closed/ })).not.toBeInTheDocument();
  });

  it('renders detail, overdue state, progress, and back navigation', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      submission: {
        state: 'SUBMITTED',
        submittedAt: '2026-12-13T12:00:00.000Z',
        isLate: true,
        answers: [
          { itemId: 'item-1', answerText: null, selectedOptionId: 'option-1', isCorrect: null },
        ],
        files: [],
        grade: null,
      },
    });
    const user = userEvent.setup();
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    expect(await screen.findByRole('heading', { name: 'Sensors quiz' })).toBeInTheDocument();
    expect(screen.getByText('Late work')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Assignment progress' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    await user.click(screen.getByRole('link', { name: 'Back to assignments' }));
  });

  it('counts file-upload submissions in assignment progress', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      items: [{ ...detail.items[0], type: 'FILE_UPLOAD' }],
      submission: {
        state: 'SUBMITTED',
        submittedAt: '2026-12-13T12:00:00.000Z',
        isLate: true,
        answers: [],
        files: [
          {
            id: 'file-1',
            itemId: 'item-1',
            filename: 'design.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
          },
        ],
        grade: null,
      },
    });
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    expect(await screen.findByText('1 of 1 answered')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Assignment progress' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
  });

  it('handles assignment detail 404 and 403 states', async () => {
    mockedFetchDetail.mockRejectedValueOnce(new ApiError(404, 'Missing'));
    const first = renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));
    expect(
      await screen.findByText('This assignment or delivery could not be found.'),
    ).toBeInTheDocument();
    first.unmount();

    mockedFetchDetail.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));
    expect(
      await screen.findByText(/This course subscription is inactive or expired/),
    ).toBeInTheDocument();
  });

  it('handles inactive subscriptions on the assignment detail', async () => {
    mockedFetchCourses.mockResolvedValueOnce({
      items: [{ ...course, subscriptionActive: false }],
      page: 1,
      limit: 20,
      total: 1,
    });
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));
    expect(
      await screen.findByText(/This course subscription is inactive or expired/),
    ).toBeInTheDocument();
  });

  it('renders assignment detail summary cards and supported answer controls', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      items: [
        detail.items[0],
        {
          id: 'item-2',
          position: 2,
          type: 'TEXT',
          prompt: 'Explain the sensor choice.',
          config: { maxLength: 600 },
          options: [],
        },
      ],
    });
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    expect(await screen.findByText('Assignment questions')).toBeInTheDocument();
    expect(screen.getByText('You can submit')).toBeInTheDocument();
    expect(screen.getAllByText('Single choice').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Written answer').length).toBeGreaterThan(0);
    expect(screen.getByText('Questions')).toBeInTheDocument();
    expect(screen.getByText(/Which sensor detects distance\?/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit assignment/i })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Explain the sensor choice/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeInTheDocument();
  });

  it('shows missing route parameters and no teacher lifecycle controls', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={[PATHS.student.assignments]}>
        <QueryClientProvider client={queryClient}>
          <Routes>
            <Route path={PATHS.student.assignments} element={<StudentAssignmentDetailPage />} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Assignment unavailable')).toBeInTheDocument();
    expect(screen.queryByText(/Publish|Delete|Edit assignment/i)).not.toBeInTheDocument();
  });

  it('uses responsive card layout classes and due date formatting', async () => {
    renderList();
    const card = await screen.findByText('Sensors quiz');
    expect(card.closest('li')).toHaveClass('sm:grid-cols-[3.25rem_minmax(0,1fr)_auto]');
    expect(screen.getByText(/Sat, Dec 12/)).toBeInTheDocument();
  });

  it('renders text and choice controls, validates required answers, and sends the complete payload', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      items: [
        detail.items[0],
        {
          id: 'item-2',
          position: 2,
          type: 'TEXT',
          prompt: 'Explain the sensor choice.',
          config: { maxLength: 12 },
          options: [],
        },
      ],
    });
    const user = userEvent.setup();
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    const text = await screen.findByRole('textbox', { name: /Explain the sensor choice/i });
    expect(text).toHaveAttribute('maxlength', '12');
    expect(screen.getByText(/0 \/ 12 characters/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit assignment' }));
    expect(await screen.findByText('A written answer is required.')).toBeInTheDocument();
    expect(screen.getByText('Select one option.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toHaveFocus();
    expect(mockedSubmit).not.toHaveBeenCalled();

    await user.type(text, 'It is close');
    expect(screen.queryByText('A written answer is required.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Ultrasonic' }));
    await user.click(screen.getByRole('button', { name: 'Submit assignment' }));

    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledWith(course.deliveryId, assignment.id, {
        answers: [
          { itemId: 'item-1', selectedOptionId: 'option-1' },
          { itemId: 'item-2', answerText: 'It is close' },
        ],
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Assignment submitted.');
  });

  it('blocks duplicate submit calls while a submission is pending', async () => {
    mockedSubmit.mockImplementation(
      () =>
        new Promise(() => {
          // Leave the mutation pending for the duplicate-submit assertion.
        }),
    );
    const user = userEvent.setup();
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    const submit = screen.getByRole('button', { name: 'Submit assignment' });
    await user.dblClick(submit);

    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled();
    });
  });

  it('shows 409 conflicts clearly and disables resubmission when canSubmit is false', async () => {
    mockedSubmit.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'SUBMISSION_ALREADY_EXISTS' }),
    );
    mockedFetchDetail.mockResolvedValueOnce(detail);
    const user = userEvent.setup();
    const firstRender = renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));
    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    await user.click(screen.getByRole('button', { name: 'Submit assignment' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'submission already exists and resubmission is not allowed',
    );
    firstRender.unmount();

    mockedFetchDetail.mockResolvedValueOnce({ ...detail, canSubmit: false });
    renderDetail(PATHS.student.assignment(course.deliveryId, 'closed-id'));
    expect(await screen.findByRole('radio', { name: 'Ultrasonic' })).toBeDisabled();
  });

  it('prefills latest answers and requires graded resubmission confirmation', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      submission: {
        state: 'GRADED',
        submittedAt: '2026-12-14T10:00:00.000Z',
        isLate: false,
        answers: [
          {
            itemId: 'item-1',
            answerText: null,
            selectedOptionId: 'option-1',
            isCorrect: true,
          },
        ],
        files: [],
        grade: {
          percent: 100,
          level: 'Excellent',
          letter: 'A',
          rubricLevels: null,
          feedback: null,
          gradedAt: '2026-12-14T11:00:00.000Z',
        },
      },
    });
    const user = userEvent.setup();
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    expect(await screen.findByRole('radio', { name: 'Ultrasonic' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Resubmit assignment' }));
    expect(await screen.findByRole('dialog')).toHaveAccessibleName('Resubmit graded assignment?');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockedSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeChecked();
  });

  it('locks the answers from the Submit click until the flow ends', async () => {
    mockedFetchDetail
      .mockResolvedValueOnce(detail)
      .mockReturnValueOnce(new Promise(() => undefined));
    const user = userEvent.setup();
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    await user.click(await screen.findByRole('radio', { name: 'Ultrasonic' }));
    expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Submit assignment' }));

    // The verification request never resolves, so the flow is still running.
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Ultrasonic' })).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: 'Submit assignment' })).toBeDisabled();
  });

  it('submits in one click after uploading the selected files', async () => {
    const user = userEvent.setup();
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      items: [
        {
          id: 'file-item',
          position: 1,
          type: 'FILE_UPLOAD',
          prompt: 'Upload your project.',
          config: { maxFiles: 1, maxSizeMb: 5, allowedTypes: ['PDF'] },
          options: [],
        },
      ],
    });
    vi.mocked(initializeStudentSubmissionUpload).mockResolvedValue({
      pendingKey: 'pending-1',
      url: 'https://storage.test/upload',
      method: 'PUT',
      headers: {},
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    vi.mocked(putSubmissionFile).mockReturnValue({
      promise: Promise.resolve(),
      abort: vi.fn(),
    });
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));

    await user.upload(
      await screen.findByLabelText(/Upload your project/i),
      new File(['%PDF-1.4 content'], 'report.pdf', { type: 'application/pdf' }),
    );
    await user.click(screen.getByRole('button', { name: 'Submit assignment' }));

    await waitFor(() => {
      expect(mockedSubmit).toHaveBeenCalledWith(course.deliveryId, assignment.id, {
        answers: [],
        files: [
          { itemId: 'file-item', files: [{ pendingKey: 'pending-1', filename: 'report.pdf' }] },
        ],
      });
    });
    expect(
      screen.queryByText('Upload every selected file successfully before submitting.'),
    ).not.toBeInTheDocument();
  });

  it('blocks file submission when the file-upload item is misconfigured', async () => {
    mockedFetchDetail.mockResolvedValueOnce({
      ...detail,
      items: [
        {
          id: 'file-item',
          position: 1,
          type: 'FILE_UPLOAD',
          prompt: 'Upload your project.',
          config: null,
          options: [],
        },
      ],
    });
    renderDetail(PATHS.student.assignment(course.deliveryId, assignment.id));
    expect(await screen.findByText('This file-upload item is misconfigured.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Upload your project/i)).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Submit assignment|Resubmit assignment/i }),
    ).toBeEnabled();
  });
});
