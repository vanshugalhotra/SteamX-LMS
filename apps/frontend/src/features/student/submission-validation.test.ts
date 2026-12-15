import { describe, expect, it } from 'vitest';
import { fileUploadConfig, validateStudentFile } from './submission-validation';

describe('student submission file validation', () => {
  const pdfConfig = { maxFiles: 2, maxSizeMb: 5, allowedTypes: ['PDF'] };
  const imageConfig = { maxFiles: 1, maxSizeMb: 2, allowedTypes: ['IMAGE'] };

  it('parses the backend file-upload config', () => {
    expect(fileUploadConfig({ maxFiles: 2, maxSizeMb: 5, allowedTypes: ['PDF'] })).toEqual(
      pdfConfig,
    );
    expect(fileUploadConfig({ maxFiles: '2', maxSizeMb: 5, allowedTypes: ['PDF'] })).toBeNull();
  });

  it('rejects disallowed MIME types and extensions', () => {
    expect(
      validateStudentFile(new File(['x'], 'notes.txt', { type: 'text/plain' }), pdfConfig),
    ).toContain('Choose an allowed file type');
  });

  it('rejects mismatched extension and MIME type', () => {
    expect(
      validateStudentFile(new File(['x'], 'photo.jpg', { type: 'application/pdf' }), pdfConfig),
    ).toContain('allowed file type');
  });

  it('rejects empty and oversized files', () => {
    expect(
      validateStudentFile(new File([], 'empty.pdf', { type: 'application/pdf' }), pdfConfig),
    ).toContain('empty');
    const bytes = new Uint8Array(2 * 1024 * 1024 + 1);
    expect(
      validateStudentFile(new File([bytes], 'large.png', { type: 'image/png' }), imageConfig),
    ).toContain('exceeds');
  });

  it('accepts allowed PDF and image files', () => {
    expect(
      validateStudentFile(new File(['%PDF-'], 'work.pdf', { type: 'application/pdf' }), pdfConfig),
    ).toBeNull();
    expect(
      validateStudentFile(
        new File([new Uint8Array([1])], 'photo.webp', { type: 'image/webp' }),
        imageConfig,
      ),
    ).toBeNull();
  });
});
