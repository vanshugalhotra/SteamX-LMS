import { describe, expect, it } from 'vitest';
import {
  assertSubmissionPromotion,
  assertValidKey,
  assertValidPrefix,
  isPendingSubmissionKey,
  StorageInvalidArgumentError,
} from './storage-keys.js';

const UUID = '123e4567-e89b-12d3-a456-426614174000';
const OTHER_UUID = '123e4567-e89b-12d3-a456-426614174001';
const KEY_PREFIX_LEN = `assets/${UUID}/`.length;

describe('assertValidKey', () => {
  it.each([
    `assets/${UUID}/${OTHER_UUID}/original`,
    `submissions/${UUID}/x.pdf`,
    `assets/${UUID}/${'x'.repeat(1_024 - KEY_PREFIX_LEN)}`,
  ])('accepts %s', (key) => {
    expect(() => assertValidKey(key)).not.toThrow();
  });

  it.each([
    `/assets/${UUID}/file`,
    `assets/${UUID}`,
    `assets/${UUID}/`,
    `assets/${UUID}/./file`,
    `assets/${UUID}/../file`,
    `assets/${UUID}//file`,
    `unknown/${UUID}/file`,
    'assets/not-a-uuid/file',
    `assets/${UUID.toUpperCase()}/file`,
    'assets/123e4567-e89b-12d3-7456-426614174000/file',
    `assets/${UUID}/has space`,
    `assets/${UUID}/has\\backslash`,
    `assets/${UUID}/caf\u00e9`,
    `assets/${UUID}/${'x'.repeat(1_025 - KEY_PREFIX_LEN)}`,
  ])('rejects %s', (key) => {
    expect(() => assertValidKey(key)).toThrow(StorageInvalidArgumentError);
  });
});

describe('assertValidPrefix', () => {
  it.each([`assets/${UUID}/`, `assets/${UUID}/${OTHER_UUID}/`, `submissions/${UUID}/`])(
    'accepts %s',
    (prefix) => {
      expect(() => assertValidPrefix(prefix)).not.toThrow();
    },
  );

  it.each([
    'assets/',
    'submissions/',
    `unknown/${UUID}/`,
    'assets/foo/',
    `assets/${UUID.toUpperCase()}/`,
    `assets/${UUID}`,
    '',
    'assets//',
    `assets/${UUID}//`,
    `assets/${UUID}/./`,
    `assets/${UUID}/../`,
  ])('rejects %s', (prefix) => {
    expect(() => assertValidPrefix(prefix)).toThrow(StorageInvalidArgumentError);
  });
});

describe('submission pending and promotion rules', () => {
  const pendingKey = `submissions/${UUID}/pending/${OTHER_UUID}/${UUID}/file.pdf`;
  const finalKey = `submissions/${UUID}/${OTHER_UUID}/${UUID}/file.pdf`;

  it('identifies pending submission keys only under submissions/.../pending/', () => {
    expect(isPendingSubmissionKey(pendingKey)).toBe(true);
    expect(isPendingSubmissionKey(finalKey)).toBe(false);
    expect(isPendingSubmissionKey(`assets/${UUID}/pending/file.pdf`)).toBe(false);
  });

  it('allows promoting a pending submission key to a final submission key', () => {
    expect(() => assertSubmissionPromotion(pendingKey, finalKey)).not.toThrow();
  });

  it.each([
    ['an asset source', `assets/${UUID}/original`, finalKey],
    ['a non-pending submission source', finalKey, `submissions/${UUID}/${OTHER_UUID}/other.pdf`],
    ['an asset destination', pendingKey, `assets/${UUID}/original`],
    ['a pending destination', pendingKey, `submissions/${UUID}/pending/${OTHER_UUID}/other.pdf`],
  ])('rejects promoting %s', (_case, sourceKey, destinationKey) => {
    expect(() => assertSubmissionPromotion(sourceKey, destinationKey)).toThrow(
      StorageInvalidArgumentError,
    );
  });
});
