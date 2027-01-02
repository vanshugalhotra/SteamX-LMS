import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { fetchStudentLessonAssetAccess } from '../api';
import { ApiError } from '@/lib/api-client';
import { ProtectedVideoPlayer } from './ProtectedVideoPlayer';

vi.mock('../api', () => ({
  fetchStudentLessonAssetAccess: vi.fn(),
}));

const hls = vi.hoisted(() => ({
  listeners: new Map<string, (event: string, data: unknown) => void>(),
}));

vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: 'parsed', ERROR: 'error' };
    on = (event: string, listener: (event: string, data: unknown) => void) => {
      hls.listeners.set(event, listener);
    };
    attachMedia = vi.fn();
    loadSource = vi.fn();
    destroy = vi.fn();
  },
}));

const reference = {
  kind: 'lesson' as const,
  deliveryId: 'delivery-1',
  lessonId: 'lesson-1',
  assetId: 'asset-1',
};

const access = () => ({
  url: 'https://example.test/lesson/index.m3u8',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  type: 'VIDEO',
  mimeType: 'application/vnd.apple.mpegurl',
  viewer: {
    name: 'Taylor Student',
    steamxId: 'STU-001',
    schoolName: 'North High',
    issuedAt: new Date().toISOString(),
  },
});

beforeEach(() => {
  hls.listeners.clear();
  vi.mocked(fetchStudentLessonAssetAccess).mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});

async function send(event: string, data: unknown) {
  await vi.waitFor(() => {
    expect(hls.listeners.has(event)).toBe(true);
  });
  act(() => hls.listeners.get(event)?.(event, data));
}

it('asks the API again after access expired, and stops when it refuses', async () => {
  vi.mocked(fetchStudentLessonAssetAccess)
    .mockResolvedValueOnce(access())
    .mockRejectedValueOnce(new ApiError(403, 'Ended', { code: 'SUBSCRIPTION_EXPIRED' }));
  render(<ProtectedVideoPlayer reference={reference} title="Wiring demo" />);
  await send('error', { fatal: true, response: { code: 403 } });
  expect(screen.getByText(/access has expired/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Access to this course has ended.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});
