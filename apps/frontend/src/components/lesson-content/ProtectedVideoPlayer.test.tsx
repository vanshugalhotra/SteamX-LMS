import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { fetchStudentLessonAssetAccess } from '@/features/student/api/api';
import { ApiError } from '@/lib/api-client';
import { ProtectedVideoPlayer } from './ProtectedVideoPlayer';

vi.mock('@/features/student/api/api', () => ({
  fetchStudentLessonAssetAccess: vi.fn(),
}));

const reference = {
  kind: 'lesson' as const,
  deliveryId: 'delivery-1',
  lessonId: 'lesson-1',
  assetId: 'asset-1',
};

const access = () => ({
  url: 'https://example.test/lesson/video.mp4',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  type: 'VIDEO',
  mimeType: 'video/mp4',
  viewer: {
    name: 'Taylor Student',
    steamxId: 'STU-001',
    schoolName: 'North High',
    issuedAt: new Date().toISOString(),
  },
});

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});

it('starts from a clean seek bar after a failed video is retried', async () => {
  const user = userEvent.setup();
  vi.mocked(fetchStudentLessonAssetAccess)
    .mockResolvedValueOnce(access())
    // The media error handler asks the API why playback failed; a server error ends in Try again.
    .mockRejectedValueOnce(new ApiError(500, 'Server error'))
    .mockResolvedValueOnce(access());
  render(<ProtectedVideoPlayer reference={reference} title="Wiring demo" />);

  const video = await screen.findByLabelText('Wiring demo');
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 });
  Object.defineProperty(video, 'currentTime', { configurable: true, value: 45 });
  fireEvent.durationChange(video);
  fireEvent.timeUpdate(video);
  expect(screen.getByText('0:45 / 2:00')).toBeInTheDocument();

  fireEvent.error(video);
  await user.click(await screen.findByRole('button', { name: 'Try again' }));

  await screen.findByLabelText('Wiring demo');
  expect(screen.getByText('0:00 / 0:00')).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Seek video' })).toBeDisabled();
});

it('gives the seek slider a readable time instead of raw seconds', async () => {
  vi.mocked(fetchStudentLessonAssetAccess).mockResolvedValueOnce(access());
  render(<ProtectedVideoPlayer reference={reference} title="Wiring demo" />);

  const video = await screen.findByLabelText('Wiring demo');
  Object.defineProperty(video, 'duration', { configurable: true, value: 125 });
  Object.defineProperty(video, 'currentTime', { configurable: true, value: 37.4 });
  fireEvent.durationChange(video);
  fireEvent.timeUpdate(video);

  expect(screen.getByRole('slider', { name: 'Seek video' })).toHaveAttribute(
    'aria-valuetext',
    '0:37 of 2:05',
  );
});

it('keeps playing when a background access refresh fails because of the network', async () => {
  vi.mocked(fetchStudentLessonAssetAccess)
    .mockResolvedValueOnce(access())
    .mockRejectedValueOnce(new ApiError(0, 'Network error. Please check your connection.'));
  render(<ProtectedVideoPlayer reference={reference} title="Wiring demo" />);
  const video = await screen.findByLabelText('Wiring demo');

  // Coming back to the tab asks for fresh access. The player starts listening in an effect that
  // can run after the video is already in the DOM, so repeat the event until it is heard.
  await waitFor(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fetchStudentLessonAssetAccess).toHaveBeenCalledTimes(2);
  });

  // Let the player handle the failed refresh before checking that nothing changed.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(screen.getByLabelText('Wiring demo')).toBe(video);
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});
