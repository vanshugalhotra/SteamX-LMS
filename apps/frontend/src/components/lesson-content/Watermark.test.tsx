import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Watermark } from './Watermark';
import { formatWatermarkTimestamp } from './watermark-utils';

afterEach(() => {
  vi.useRealTimers();
});

it('renders backend identity and a formatted timestamp', () => {
  vi.useFakeTimers();
  const now = new Date('2026-12-19T07:37:00.000Z');
  vi.setSystemTime(now);

  const { container } = render(
    <Watermark identity={{ name: 'Taylor Student', steamxId: 'STU-001' }}>
      <div>Video content</div>
    </Watermark>,
  );

  const watermark = container.querySelector('.watermark-overlay');
  expect(screen.getByText('Taylor Student')).toBeInTheDocument();
  expect(screen.getByText(`STU-001 · ${formatWatermarkTimestamp(now)}`)).toBeInTheDocument();
  expect(watermark).not.toHaveAttribute('contenteditable');
  expect(watermark).toHaveAttribute('aria-hidden', 'true');
});

it('shows the fullscreen control but no watermark without viewer identity', () => {
  const { container } = render(
    <Watermark>
      <div>Admin preview content</div>
    </Watermark>,
  );

  expect(screen.getByRole('button', { name: 'Expand media' })).toBeInTheDocument();
  expect(container.querySelector('.watermark-overlay')).not.toBeInTheDocument();
});

it('requests fullscreen on the watermark wrapper', async () => {
  const user = userEvent.setup();
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'requestFullscreen',
  );
  const requestFullscreen = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
    configurable: true,
    value: requestFullscreen,
  });

  try {
    const { container } = render(
      <Watermark identity={{ name: 'Taylor Student', steamxId: 'STU-001' }}>
        <video />
      </Watermark>,
    );
    const wrapper = container.querySelector('.watermark-container');

    await user.click(screen.getByRole('button', { name: 'Expand media' }));

    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(requestFullscreen.mock.contexts[0]).toBe(wrapper);
    expect(requestFullscreen.mock.contexts[0]).not.toBe(container.querySelector('video'));
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', originalDescriptor);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
    }
  }
});

it('uses expanded mode instead of native fullscreen on iPhone Safari', async () => {
  const user = userEvent.setup();
  const originalDescriptor = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  });

  try {
    const { container } = render(
      <Watermark identity={{ name: 'Taylor Student', steamxId: 'STU-001' }}>
        <video />
      </Watermark>,
    );

    await user.click(screen.getByRole('button', { name: 'Expand media' }));

    expect(container.querySelector('.watermark-container')).toHaveClass('watermark-expanded');
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(navigator, 'userAgent', originalDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'userAgent');
    }
  }
});

it('updates the displayed time on the configured interval', () => {
  vi.useFakeTimers();
  const initialTime = new Date('2026-12-19T07:37:00.000Z');
  vi.setSystemTime(initialTime);

  render(
    <Watermark
      identity={{ name: 'Taylor Student', steamxId: 'STU-001' }}
      timestampIntervalMs={60_000}
    >
      <div>PDF content</div>
    </Watermark>,
  );
  expect(screen.getByText(new RegExp(formatWatermarkTimestamp(initialTime)))).toBeInTheDocument();

  const nextTime = new Date(initialTime.getTime() + 60_000);
  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(screen.getByText(new RegExp(formatWatermarkTimestamp(nextTime)))).toBeInTheDocument();
});
