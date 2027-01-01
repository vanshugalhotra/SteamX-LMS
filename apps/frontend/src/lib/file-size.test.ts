import { expect, it } from 'vitest';
import { formatFileSize } from './file-size';

it.each([
  [900, '900 B'],
  [5.3 * 1024 * 1024, '5.3 MB'],
  [10 * 1024 * 1024, '10 MB'],
])('shows %d bytes as %s', (bytes, text) => {
  expect(formatFileSize(bytes)).toBe(text);
});
