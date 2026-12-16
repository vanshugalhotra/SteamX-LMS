import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import {
  fetchAllTeacherSubmissions,
  fetchDeliveryAssignment,
  fetchTeacherSubmission,
  fetchTeacherSubmissionFileDownload,
  fetchTeacherSubmissions,
  gradeTeacherSubmission,
} from '../api/api';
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

const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);
const mockedFetchAllSubmissions = vi.mocked(fetchAllTeacherSubmissions);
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

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[path]}>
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
    </MemoryRouter>,
  );
}

beforeEach(() => {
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
    mockedFetchDetail.mockResolvedValue({
      ...detail,
      submission: { ...detail.submission, state: 'SUBMITTED', grade: null },
    });
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const gradeLevel = await screen.findByRole('combobox', { name: 'Overall grade level' });
    await user.click(gradeLevel);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: '4+' }));
    expect(gradeLevel).toHaveValue('4+');
  });

  it('searches students in the submission roster', async () => {
    const user = userEvent.setup();
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));

    const search = await screen.findByRole('searchbox', { name: 'Search students' });
    await user.type(search, 'Aarav');
    expect(screen.queryByText('Diya Kapoor')).not.toBeInTheDocument();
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
      .mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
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
    expect(await screen.findByText('Submission not found.')).toBeInTheDocument();
    notFound.unmount();

    mockedFetchDetail.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderAt(PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'));
    expect(
      await screen.findByText("You don't have access to this submission."),
    ).toBeInTheDocument();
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
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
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
