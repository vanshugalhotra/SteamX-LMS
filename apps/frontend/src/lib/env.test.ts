import { describe, expect, it, vi } from 'vitest';

// The shared setup replaces this module; these tests need the real one.
vi.unmock('@/lib/env');
vi.stubEnv('VITE_API_URL', 'http://localhost:3333');
vi.stubEnv('VITE_MARKETING_URL', '');
const { parseEnv } = await import('./env');

describe('parseEnv', () => {
  it('accepts an API URL with or without a marketing URL', () => {
    expect(parseEnv({ VITE_API_URL: 'http://localhost:3333' }).VITE_API_URL).toBe(
      'http://localhost:3333',
    );
    expect(
      parseEnv({ VITE_API_URL: 'https://api.test', VITE_MARKETING_URL: '' }).VITE_MARKETING_URL,
    ).toBe('');
  });

  it('refuses a missing or malformed URL', () => {
    expect(() => parseEnv({})).toThrow('VITE_API_URL');
    expect(() => parseEnv({ VITE_API_URL: 'api' })).toThrow('VITE_API_URL');
    expect(() =>
      parseEnv({ VITE_API_URL: 'https://api.test', VITE_MARKETING_URL: 'site' }),
    ).toThrow('VITE_MARKETING_URL');
  });

  it('starts in browsers without URL.canParse, such as Safari 16', () => {
    const canParse = Object.getOwnPropertyDescriptor(URL, 'canParse');
    Reflect.deleteProperty(URL, 'canParse');
    try {
      expect(parseEnv({ VITE_API_URL: 'https://api.test' }).VITE_API_URL).toBe('https://api.test');
    } finally {
      if (canParse) Object.defineProperty(URL, 'canParse', canParse);
    }
  });
});
