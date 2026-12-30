import { describe, expect, it } from 'vitest';
import {
  canPreview,
  deleteBlockedReason,
  isAssetProcessing,
  libraryNote,
  previewUnavailableMessage,
  replaceBlockedReason,
} from './asset-rules';
import type { AssetFileStatus } from './types';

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

describe('libraryNote', () => {
  const file = (status: AssetFileStatus) => ({
    id: 'file-1',
    status,
    lastError: null,
    mimeType: 'video/mp4',
    sizeBytes: 1,
    originalFilename: 'motor.mp4',
  });

  it('says nothing about a Ready asset', () => {
    expect(libraryNote({ file: file('READY'), replacement: null })).toBeNull();
  });
  // These assets are also listed under Processing, Not finished or Failed, so the card explains it.
  it.each(['UPLOADING', 'UPLOADED', 'PROCESSING', 'FAILED'] as const)(
    'says the current file is live while its replacement is %s',
    (status) => {
      const note = libraryNote({ file: file('READY'), replacement: { status, lastError: null } });
      expect(note?.text).toMatch(/current file (is still|stays) live/i);
      expect(note?.failed).toBe(status === 'FAILED');
    },
  );
});
