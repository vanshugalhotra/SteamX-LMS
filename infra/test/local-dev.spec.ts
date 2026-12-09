import { describe, expect, it } from 'vitest';
import { parseLocalDevContext } from '../lib/local-dev.js';

describe('parseLocalDevContext', () => {
  it('defaults to disabled and accepts explicit boolean context values', () => {
    expect(parseLocalDevContext(undefined)).toBe(false);
    expect(parseLocalDevContext(false)).toBe(false);
    expect(parseLocalDevContext('false')).toBe(false);
    expect(parseLocalDevContext(true)).toBe(true);
    expect(parseLocalDevContext('true')).toBe(true);
  });

  it('rejects invalid context values', () => {
    expect(() => parseLocalDevContext('yes')).toThrow(
      'CDK context "localDev" must be true or false.',
    );
  });
});
