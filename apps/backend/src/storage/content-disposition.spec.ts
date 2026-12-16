import { describe, expect, it } from 'vitest';
import { buildContentDisposition } from './content-disposition.js';

describe('buildContentDisposition', () => {
  it.each([
    [undefined, 'inline'],
    ['inline', 'inline'],
    ['attachment', 'attachment'],
  ] as const)(
    'returns the bare %s disposition when there is no filename',
    (disposition, expected) => {
      expect(buildContentDisposition(undefined, disposition)).toBe(expected);
    },
  );

  it('uses the requested disposition with a sanitized filename', () => {
    expect(buildContentDisposition('student report.pdf', 'attachment')).toBe(
      `attachment; filename="student_report.pdf"; filename*=UTF-8''student%20report.pdf`,
    );
  });

  it.each([
    ['quoted"name.pdf', 'quoted_name.pdf'],
    ['semi;colon.pdf', 'semi_colon.pdf'],
    ['folder\\file/name.pdf', 'folderfilename.pdf'],
    ['line\r\nbreak.pdf', 'linebreak.pdf'],
    ['nul\u0000byte.pdf', 'nulbyte.pdf'],
    ['a%41.pdf', 'a_41.pdf'],
  ])('sanitizes %s in ASCII fallback', (filename, fallback) => {
    const disposition = buildContentDisposition(filename);
    expect(disposition).toContain(`filename="${fallback}"`);
    expect(disposition).not.toMatch(/[\r\n\0]/);
    expect(disposition.match(/filename="([^"]*)"/)?.[1]).not.toContain('"');
  });

  it('limits the ASCII fallback to 150 characters', () => {
    const disposition = buildContentDisposition(`${'a'.repeat(160)}.pdf`);
    const fallback = disposition.match(/filename="([^"]*)"/)?.[1];
    expect(fallback).toHaveLength(150);
  });

  it('limits the Unicode filename as well as the ASCII fallback', () => {
    const disposition = buildContentDisposition(`${'😀'.repeat(200)}.pdf`);
    const encodedFilename = disposition.match(/filename\*=UTF-8''([^;]*)/)?.[1];
    expect(encodedFilename).toBe(encodeURIComponent('😀'.repeat(150)));
  });

  it.each(['', '\u0000\u001f\u007f'])(
    'uses file for both filename forms when nothing survives sanitizing (%j)',
    (filename) => {
      expect(buildContentDisposition(filename)).toBe(
        `inline; filename="file"; filename*=UTF-8''file`,
      );
    },
  );

  it.each(['नमस्ते.pdf', 'தமிழ்.pdf', '📘😀.pdf'])(
    'preserves Unicode names in filename* (%s)',
    (filename) => {
      const disposition = buildContentDisposition(filename);
      expect(disposition).toContain(`filename*=UTF-8''${encodeURIComponent(filename)}`);
      expect(disposition).not.toMatch(/[\r\n\0]/);
    },
  );

  it('uses file as the ASCII fallback for a whitespace-only name', () => {
    expect(buildContentDisposition('   ')).toContain('filename="file"');
  });

  it('percent-encodes RFC 5987 special characters', () => {
    expect(buildContentDisposition("!'()*")).toContain("filename*=UTF-8''%21%27%28%29%2A");
  });
});
