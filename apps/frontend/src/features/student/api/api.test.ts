import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  completeStudentLesson,
  fetchStudentDashboardAssignments,
  fetchStudentDashboardCourses,
  fetchStudentDashboardRecentGrades,
  fetchStudentAssignmentGrades,
  fetchStudentDeliveryOutline,
  fetchStudentDeliveryProgress,
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
  initializeStudentSubmissionUpload,
  fetchStudentSubmissionFileDownload,
} from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => {
  mockedApiFetch.mockReset();
  mockedApiFetch.mockResolvedValue({});
});

describe('student delivery learning APIs', () => {
  it("fetches this student's grades and server-computed average for a delivery", async () => {
    await fetchStudentAssignmentGrades('delivery-1');

    expect(mockedApiFetch).toHaveBeenCalledWith('/learning/deliveries/delivery-1/grades');
  });

  describe('student dashboard APIs', () => {
    it('fetches course progress, state, and the next lesson from the dashboard endpoint', async () => {
      const courses = [
        {
          deliveryId: 'delivery-1',
          deliveryLabel: 'Section A',
          courseId: 'course-1',
          courseTitle: 'Robotics',
          state: 'IN_PROGRESS',
          completedLessons: 2,
          releasedLessons: 5,
          progressPercent: 40,
          nextLesson: {
            lessonId: 'lesson-1',
            moduleId: 'module-1',
            title: 'Build a circuit',
            moduleTitle: 'Circuits',
          },
        },
      ];
      mockedApiFetch.mockResolvedValue(courses);

      await expect(fetchStudentDashboardCourses()).resolves.toBe(courses);
      expect(mockedApiFetch).toHaveBeenCalledWith('/dashboard/student/courses');
    });

    it('preserves the total and bounded assignment items from the dashboard endpoint', async () => {
      const assignments = {
        total: 14,
        items: [
          {
            assignmentId: 'assignment-1',
            deliveryId: 'delivery-1',
            title: 'Circuit check',
            status: 'OVERDUE',
            dueAt: '2026-12-17T10:00:00.000Z',
          },
        ],
      };
      mockedApiFetch.mockResolvedValue(assignments);

      await expect(fetchStudentDashboardAssignments()).resolves.toBe(assignments);
      expect(mockedApiFetch).toHaveBeenCalledWith('/dashboard/student/assignments');
    });

    it('fetches recent grades from the student dashboard endpoint', async () => {
      const grades = {
        items: [
          {
            submissionId: 'submission-1',
            assignmentId: 'assignment-1',
            assignmentTitle: 'Circuit check',
            deliveryId: 'delivery-1',
            courseTitle: 'Robotics',
            gradePercent: 88,
            level: '4',
            feedbackPreview: null,
            gradedAt: '2026-12-17T10:00:00.000Z',
            isAutoGraded: true,
          },
        ],
      };
      mockedApiFetch.mockResolvedValue(grades);

      await expect(fetchStudentDashboardRecentGrades()).resolves.toBe(grades);
      expect(mockedApiFetch).toHaveBeenCalledWith('/dashboard/student/recent-grades');
    });
  });

  it('fetches the student-scoped delivery outline', async () => {
    await fetchStudentDeliveryOutline('delivery-1');

    expect(mockedApiFetch).toHaveBeenCalledWith('/learning/deliveries/delivery-1/outline');
  });

  it('fetches the student-scoped delivery progress', async () => {
    await fetchStudentDeliveryProgress('delivery-1');

    expect(mockedApiFetch).toHaveBeenCalledWith('/learning/deliveries/delivery-1/progress');
  });

  it('completes a lesson through the student delivery endpoint', async () => {
    await completeStudentLesson('delivery-1', 'lesson-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/completion',
      { method: 'PUT' },
    );
  });

  it('fetches lesson content through the student delivery endpoint', async () => {
    await fetchStudentLessonContent('delivery-1', 'lesson-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/content',
    );
  });

  it('fetches lesson asset URLs through the student-scoped access endpoint', async () => {
    await fetchStudentLessonAssetAccess('delivery-1', 'lesson-1', 'asset-1');

    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/lessons/lesson-1/assets/asset-1/access',
    );
  });

  it('initializes a direct student submission upload', async () => {
    await initializeStudentSubmissionUpload('delivery-1', 'assignment-1', 'item-1', {
      filename: 'work.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 123,
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/assignments/assignment-1/items/item-1/submission-files',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: 'work.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 123,
        }),
      },
    );
  });

  it('requests an authorized download URL for a submitted file', async () => {
    await fetchStudentSubmissionFileDownload('delivery-1', 'assignment-1', 'file-1');
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/learning/deliveries/delivery-1/assignments/assignment-1/submission/files/file-1/download',
    );
  });
});
