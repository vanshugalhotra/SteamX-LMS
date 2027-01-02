import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { vi } from 'vitest';

// findBy*/waitFor default to 1s, which a busy CI runner can exceed while a
// popover or mutation settles. A wrong result still fails, just later.
configure({ asyncUtilTimeout: 3000 });

vi.mock('@/lib/env', () => ({
  env: { VITE_API_URL: 'http://localhost:3333' },
}));

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  },
});

Object.defineProperty(HTMLDialogElement.prototype, 'close', {
  configurable: true,
  value(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  },
});

// jsdom does not implement pointer capture.
Object.defineProperty(Element.prototype, 'setPointerCapture', {
  configurable: true,
  value: vi.fn(),
});

// jsdom has no layout, so it does not implement scrolling an element into view.
Object.defineProperty(Element.prototype, 'scrollIntoView', {
  configurable: true,
  value: vi.fn(),
});

// jsdom has no layout, so it lacks media queries and observers. Tests run as a desktop browser.
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) =>
    Object.assign(new EventTarget(), { media: query, matches: query.includes('min-width') }),
});

class FakeResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
}

/** Reports everything as visible. */
class FakeIntersectionObserver {
  disconnect = vi.fn();
  private readonly callback: (entries: { isIntersecting: boolean }[]) => void;
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    this.callback = callback;
  }
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
}

Object.defineProperty(window, 'ResizeObserver', { configurable: true, value: FakeResizeObserver });
Object.defineProperty(window, 'IntersectionObserver', {
  configurable: true,
  value: FakeIntersectionObserver,
});
