import { fileSizeLimit } from './submission-files.js';

describe('fileSizeLimit', () => {
  it('uses the item limit when it is below the platform cap', () => {
    expect(fileSizeLimit(5)).toBe(5 * 1024 * 1024);
  });

  it('never exceeds the 25 MiB platform cap for submission files', () => {
    expect(fileSizeLimit(100)).toBe(25 * 1024 * 1024);
  });
});
