import { describe, expect, it } from 'vitest';
import {
  canPreview,
  deleteBlockedReason,
  isAssetProcessing,
  nextStatus,
  previewUnavailableMessage,
  replaceBlockedReason,
  replacementNotice,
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

describe('replacementNotice', () => {
  it('says why the live file was not replaced', () => {
    expect(replacementNotice({ status: 'FAILED', lastError: 'MEDIACONVERT_JOB_FAILED' })).toContain(
      'The video could not be converted.',
    );
    expect(replacementNotice({ status: 'UPLOADING', lastError: null })).toContain('did not finish');
    expect(replacementNotice({ status: 'PROCESSING', lastError: null })).toBeNull();
    expect(replacementNotice(null)).toBeNull();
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
  it('toggles the status', () => {
    expect(nextStatus('ACTIVE')).toBe('ARCHIVED');
    expect(nextStatus('ARCHIVED')).toBe('ACTIVE');
  });
});
