import { Prisma } from '../generated/prisma/client.js';
import { scrubErrorText, serializeError } from './serialize-error.js';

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
});
