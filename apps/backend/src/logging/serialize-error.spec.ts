import { Prisma } from '../generated/prisma/client.js';
import { formatFatalFallback } from './fatal-error.js';
import { scrubErrorText, serializeError } from './serialize-error.js';

const SCHOOL_ID = '0b6a3c9e-2f4d-4c1a-9e8b-1d2f3a4b5c6d';
const STUDENT_ID = '7e8f9a0b-1c2d-4e3f-8a9b-0c1d2e3f4a5b';

describe('serializeError', () => {
  it('serializes Prisma errors without a stack trace', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'Invalid query invocation:\n\n  canceling statement due to statement timeout',
      {
        code: 'P2010',
        clientVersion: '7.10.0',
        meta: {
          modelName: 'Submission',
          target: ['private_column'],
          driverAdapterError: {
            cause: {
              originalCode: '57014',
            },
          },
        },
      },
    );

    const serialized = serializeError(error);

    expect(serialized).toEqual({
      type: 'PrismaClientKnownRequestError',
      prismaCode: 'P2010',
      postgresCode: '57014',
      target: ['private_column'],
      modelName: 'Submission',
    });
    expect(serialized).not.toHaveProperty('stack');
    expect(serialized).not.toHaveProperty('message');
  });

  it('keeps stack traces for non-Prisma errors', () => {
    const serialized = serializeError(new Error('ordinary error'));

    expect(serialized).toHaveProperty('type', 'Error');
    expect(serialized).toHaveProperty('message', 'ordinary error');
    expect(serialized).toHaveProperty('stack');
  });

  it('scrubs presigned URL query values and CloudFront signed fields', () => {
    const serialized = serializeError(
      new Error(
        'Upload failed: https://media.example.test/path?X-Amz-Signature=fake-signature&X-Amz-Credential=fake-credential Signature=fake-policy',
      ),
    );
    const message = String(serialized.message);
    const stack = String(serialized.stack);

    expect(message).toContain('https://media.example.test/path');
    expect(message).not.toContain('fake-signature');
    expect(message).not.toContain('fake-credential');
    expect(message).not.toContain('fake-policy');
    expect(stack).not.toContain('fake-signature');
  });

  it('strips query strings and replaces named sensitive values', () => {
    expect(
      scrubErrorText(
        'https://example.test/file?Expires=123&Policy=policy-value&Key-Pair-Id=key-value',
      ),
    ).toBe('https://example.test/file');
  });

  // Submission keys name the school and student; asset keys are redacted too for one simple rule.
  it('redacts storage keys in messages but keeps source file paths in stacks', () => {
    const key = `submissions/${SCHOOL_ID}/${STUDENT_ID}/final/report.pdf`;
    const serialized = serializeError(new Error(`Copy failed for ${key}`));

    expect(serialized.message).toBe('Copy failed for submissions/<redacted>');
    expect(scrubErrorText('s3://bucket/assets/' + SCHOOL_ID + '/original')).toBe(
      's3://bucket/assets/<redacted>',
    );
    expect(scrubErrorText('at x (file:///app/dist/assets/assets.service.js:10:2)')).toBe(
      'at x (file:///app/dist/assets/assets.service.js:10:2)',
    );
  });

  it('scrubs nested causes, copied SDK properties and aggregated errors', () => {
    const key = `submissions/${SCHOOL_ID}/${STUDENT_ID}/pending/a.pdf`;
    const s3Error = Object.assign(new Error('Access Denied'), {
      name: 'AccessDenied',
      Key: key,
      $metadata: { httpStatusCode: 403 },
    });
    const wrapped = Object.assign(
      new Error('Storage call failed', {
        cause: new Error('https://bucket.example.test/x?X-Amz-Signature=nested-signature'),
      }),
      { options: { cause: s3Error } },
    );
    const aggregate = new AggregateError(
      [wrapped, new Error(`cleanup failed for ${key}`)],
      'Submission failed',
    );

    const logged = JSON.stringify(serializeError(aggregate));

    expect(logged).not.toContain('nested-signature');
    expect(logged).not.toContain(STUDENT_ID);
    expect(logged).toContain('AccessDenied');
    expect(logged).toContain('"httpStatusCode":403');
  });

  it('stops at a fixed depth when an error refers back to itself', () => {
    const error = new Error('loop') as Error & { self?: unknown };
    error.self = { error };

    expect(() => JSON.stringify(serializeError(error))).not.toThrow();
  });
});

describe('formatFatalFallback', () => {
  // Startup crashes happen before the app logger exists; the alarm only matches JSON levels.
  it('writes one scrubbed JSON line at fatal that names the failed dependency', () => {
    const line = formatFatalFallback(
      new Error('Failed to connect to PostgreSQL', {
        cause: new Error('https://db.example.test/?Signature=fake-value'),
      }),
      new Date('2026-01-01T00:00:00.000Z'),
    );

    expect(line.endsWith('\n')).toBe(true);
    const parsed = JSON.parse(line) as { level: string; msg: string; err: { message: string } };
    expect(parsed).toMatchObject({ level: 'fatal', msg: 'Fatal process error' });
    expect(parsed.err.message).toContain('Failed to connect to PostgreSQL');
    expect(line).not.toContain('fake-value');
  });
});
