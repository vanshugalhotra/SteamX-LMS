import { describe, expect, it } from 'vitest';
import {
  canPreview,
  deleteBlockedReason,
  isAssetProcessing,
  previewUnavailableMessage,
  replaceBlockedReason,
} from './asset-rules';

describe('deleteBlockedReason', () => {
  it('blocks delete while lessons use the asset', () => {
    expect(deleteBlockedReason({ usedInTotal: 1, processing: false })).toBe(
      'Used in 1 lesson. Remove it from that lesson first.',
    );
    expect(deleteBlockedReason({ usedInTotal: 3, processing: false })).toContain('3 lessons');
  });
  it('blocks delete while a file is processing, and allows it otherwise', () => {
    expect(deleteBlockedReason({ usedInTotal: 0, processing: true })).not.toBeNull();
    expect(deleteBlockedReason({ usedInTotal: 0, processing: false })).toBeNull();
  });
});

describe('isAssetProcessing', () => {
  it.each([
    ['UPLOADED', true],
    ['PROCESSING', true],
    // An abandoned upload must stay fixable, so it does not count.
    ['UPLOADING', false],
    ['READY', false],
    ['FAILED', false],
  ] as const)('%s -> %s, for the file and for its replacement', (status, expected) => {
    expect(isAssetProcessing({ file: { status }, replacement: null })).toBe(expected);
    expect(
      isAssetProcessing({ file: { status: 'READY' }, replacement: { status, lastError: null } }),
    ).toBe(expected);
  });
});

describe('replace, preview and status rules', () => {
  it('blocks replace while a file is processing', () => {
    expect(replaceBlockedReason(true, 'IMAGE')).not.toBeNull();
    expect(replaceBlockedReason(false, 'IMAGE')).toBeNull();
    expect(replaceBlockedReason(false, 'PPTX')).toContain('PPTX');
  });
  it('previews only READY files', () => {
    expect(canPreview('READY')).toBe(true);
    expect(canPreview('FAILED')).toBe(false);
    expect(
      previewUnavailableMessage({ status: 'FAILED', lastError: 'PROCESSING_TIMED_OUT' }, 'VIDEO'),
    ).toContain('Processing took too long.');
    expect(canPreview('READY', 'PPTX')).toBe(false);
    expect(previewUnavailableMessage({ status: 'READY', lastError: null }, 'PPTX')).toContain(
      'not supported',
    );
  });
});
