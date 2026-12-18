import { fileSizeLimit } from './submission-files.js';

describe('fileSizeLimit', () => {
  it.each([
    ['item limit', 5, 5 * 1024 * 1024],
    ['platform cap', 100, 25 * 1024 * 1024],
  ])('uses the %s', (_case, maxSizeMb, expected) => {
    expect(fileSizeLimit(maxSizeMb)).toBe(expected);
  });
});
