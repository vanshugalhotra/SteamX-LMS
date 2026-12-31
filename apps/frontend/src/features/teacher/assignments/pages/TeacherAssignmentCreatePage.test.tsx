import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { CreateDeliveryAssignmentPayload } from '../model/types';

const mocks = vi.hoisted(() => ({
  create: vi.fn<
    (variables: { deliveryId: string; payload: CreateDeliveryAssignmentPayload }) => Promise<{
      id: string;
      title: string;
    }>
  >(),
  publish: vi.fn(),
  modules: [] as unknown[],
  toastMessage: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { message: mocks.toastMessage, success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: () => ({
    data: {
      id: 'delivery-1',
      course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
      activeStudentCount: 24,
      status: 'ACTIVE',
      subscriptionActive: true,
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDeliveryReleaseOutline: () => ({
    data: { modules: mocks.modules },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/features/assignments/queries', () => ({
  useAssignmentDefaults: () => ({
    data: {
      rubric: {
        size: 4,
        categories: [
          { name: 'Knowledge', description: null },
          { name: 'Thinking', description: null },
          { name: 'Application', description: null },
          { name: 'Communication', description: null },
        ],
      },
      gradeLevels: [],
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
        feedback: { maxLength: 5000 },
      },
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('../queries', () => ({
  useCreateDeliveryAssignment: () => ({ mutateAsync: mocks.create, isPending: false }),
  usePublishDeliveryAssignment: () => ({ mutateAsync: mocks.publish, isPending: false }),
}));

import { TeacherAssignmentCreatePage } from './TeacherAssignmentCreatePage';

function renderPage() {
  return render(
    <TestRouter initialEntries={[PATHS.teacher.deliveryAssignmentNew('delivery-1')]}>
      <Routes>
        <Route
          path="/steamx/teacher/deliveries/:id/assignments/new"
          element={<TeacherAssignmentCreatePage />}
        />
        <Route
          path="/steamx/teacher/deliveries/:id/assignments/:assignmentId"
          element={<p>Created assignment detail</p>}
        />
        <Route path="/steamx/teacher/deliveries/:id/assignments" element={<p>Assignment list</p>} />
      </Routes>
    </TestRouter>,
  );
}

describe('TeacherAssignmentCreatePage', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.toastMessage.mockReset();
    mocks.create.mockResolvedValue({ id: 'assignment-1', title: 'Reflection' });
    mocks.publish.mockReset();
    mocks.publish.mockResolvedValue({});
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    mocks.modules = [];
  });

  it('saves an unfinished draft, but asks for everything before publishing', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Create and publish' }));

    expect(await screen.findByText('Enter a due date to publish')).toBeInTheDocument();
    // The checklist beside the form uses the same words.
    expect(
      within(screen.getByRole('region', { name: 'Questions' })).getByText(
        'Add at least one question',
      ),
    ).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
    const title = screen.getByRole('textbox', { name: /^Title/ });
    expect(title).toHaveAccessibleDescription('Enter a title');
    expect(title).toHaveFocus();

    await user.type(title, 'Reflection');
    expect(title).not.toHaveAccessibleDescription();

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(await screen.findByText('Created assignment detail')).toBeInTheDocument();
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Reflection saved as draft');
  });

  async function fillAndPublish() {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole('textbox', { name: /^Title/ }), 'Reflection');
    await user.click(screen.getByLabelText(/^Due date/));
    await user.click(await screen.findByRole('button', { name: 'In 1 week' }));
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.type(screen.getByRole('textbox', { name: 'Question (required)' }), 'Explain');
    await user.click(screen.getByRole('button', { name: 'Create and publish' }));
  }

  it('creates and publishes in one step', async () => {
    await fillAndPublish();
    expect(await screen.findByText('Created assignment detail')).toBeInTheDocument();
    expect(mocks.publish).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      assignmentId: 'assignment-1',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Reflection published');
  });

  it('opens the saved draft when publishing fails, so it cannot be created twice', async () => {
    mocks.publish.mockRejectedValueOnce(new ApiError(409, 'Conflict', { code: 'CONFLICT' }));
    await fillAndPublish();
    expect(await screen.findByText('Created assignment detail')).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.toastError.mock.calls[0][0]).toMatch(/^Saved as draft, but not published\./);
  });

  it('attaches to a lesson, marks unreleased ones and leaves out teacher-only ones', async () => {
    const lesson = { id: 'lesson-1', title: 'Sensors', audience: 'STUDENT', released: false };
    mocks.modules = [
      {
        id: 'module-1',
        title: 'Basics',
        lessons: [lesson, { ...lesson, id: 'lesson-2', title: 'Key', audience: 'TEACHER_ONLY' }],
      },
    ];
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole('textbox', { name: /^Title/ }), 'Reflection');
    await user.click(screen.getByRole('combobox', { name: 'Attach to' }));
    expect(screen.queryByRole('option', { name: /Key/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Basics › Sensors (not released)' }));
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() => {
      expect(mocks.create.mock.calls[0][0].payload).toMatchObject({ lessonId: 'lesson-1' });
    });
    expect(mocks.create.mock.calls[0][0].payload).not.toHaveProperty('moduleId');
  });

  it('serializes single-choice options, answer key, and item order', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole('textbox', { name: /^Title/ }), 'Quiz');
    await user.click(screen.getByRole('button', { name: 'Single choice' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Question (required)' }),
      'Which is correct?',
    );
    await user.type(screen.getByRole('textbox', { name: 'Option 1 text' }), 'First');
    await user.type(screen.getByRole('textbox', { name: 'Option 2 text' }), 'Second');
    await user.click(screen.getByRole('radio', { name: 'Set option 2 as correct' }));
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith({
        deliveryId: 'delivery-1',
        payload: {
          id: mocks.create.mock.calls[0][0].payload.id,
          title: 'Quiz',
          description: null,
          dueAt: null,
          blueprint: {
            items: [
              {
                type: 'SINGLE_CHOICE',
                prompt: 'Which is correct?',
                options: [
                  { text: 'First', isCorrect: false },
                  { text: 'Second', isCorrect: true },
                ],
              },
            ],
            rubric: null,
            allowResubmission: false,
          },
        },
      });
    });
  });

  it('creates a file-upload item with server-supported file and size settings', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole('textbox', { name: /^Title/ }), 'Upload');
    await user.click(screen.getByRole('button', { name: 'File upload' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Question (required)' }),
      'Upload your sketch',
    );
    const maxFiles = screen.getByRole('spinbutton', { name: 'Maximum files' });
    await user.clear(maxFiles);
    await user.type(maxFiles, '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Accepted files' }), 'PDF only');
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith({
        deliveryId: 'delivery-1',
        payload: {
          id: mocks.create.mock.calls[0][0].payload.id,
          title: 'Upload',
          description: null,
          dueAt: null,
          blueprint: {
            items: [
              {
                type: 'FILE_UPLOAD',
                prompt: 'Upload your sketch',
                config: {
                  maxFiles: 2,
                  maxSizeMb: 10,
                  allowedTypes: ['PDF'],
                },
              },
            ],
            rubric: null,
            allowResubmission: false,
          },
        },
      });
    });
  });

  it('treats a duplicate create as already created and returns to the list', async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValueOnce(
      new ApiError(409, 'Duplicate request', { code: 'DUPLICATE_REQUEST' }),
    );
    renderPage();
    await user.type(screen.getByRole('textbox', { name: /^Title/ }), 'Reflection');
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.type(screen.getByRole('textbox', { name: 'Question (required)' }), 'Explain');
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Assignment list')).toBeInTheDocument();
    expect(mocks.toastMessage).toHaveBeenCalledWith(
      'Assignment was already created. The assignments list has been refreshed.',
    );
  });
});
