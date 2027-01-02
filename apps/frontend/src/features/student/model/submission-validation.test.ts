import { describe, expect, it } from 'vitest';
import {
  fileUploadConfig,
  studentFileMimeType,
  validateStudentFile,
  validateSubmission,
} from './submission-validation';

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

  it('explains iPhone photos, whatever type the browser reports', () => {
    expect(validateStudentFile(new File(['x'], 'IMG_2034.HEIC'), imageConfig)).toContain('HEIC');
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

  it('accepts a PPTX only where allowed, even when the browser reports no type', () => {
    const file = new File(['PK'], 'Slides.PPTX');
    expect(studentFileMimeType(file)).toBe(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    expect(validateStudentFile(file, { ...pdfConfig, allowedTypes: ['PPTX'] })).toBeNull();
    expect(validateStudentFile(file, pdfConfig)).toContain('allowed file type');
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

it('measures a written answer without the spaces around it, as the API does, and accepts code', () => {
  const item = {
    id: 'text',
    position: 1,
    type: 'TEXT' as const,
    prompt: 'Write.',
    config: { maxLength: 18 },
    options: [],
  };
  expect(validateSubmission([item], { text: '  #include <Servo.h>  ' }, {})).toEqual({});
  expect(validateSubmission([item], { text: '   ' }, {})).toEqual({ text: 'Write an answer.' });
});
