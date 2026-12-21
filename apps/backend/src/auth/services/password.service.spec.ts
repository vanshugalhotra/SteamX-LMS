import type { PinoLogger } from 'nestjs-pino';
import { describe, expect, it, vi } from 'vitest';
import { PasswordPolicyError } from '../../common/validators/password-policy.js';
import { PasswordService } from './password.service.js';

describe('PasswordService', () => {
  const logger = { setContext: vi.fn(), error: vi.fn() };
  const passwords = new PasswordService(logger as unknown as PinoLogger);

  beforeEach(() => {
    logger.error.mockClear();
  });

  it('hashes with Argon2id and verifies the correct password', async () => {
    const encodedHash = await passwords.hash('correct horse battery staple');

    expect(encodedHash).toMatch(/^\$argon2id\$/);
    expect(await passwords.verify(encodedHash, 'correct horse battery staple')).toBe(true);
  });

  it('hashes a new password only when it meets the policy', async () => {
    await expect(passwords.hashNewPassword('weakpass', 'USER123')).rejects.toBeInstanceOf(
      PasswordPolicyError,
    );

    const encodedHash = await passwords.hashNewPassword('Strong-pass1', 'USER123');
    expect(await passwords.verify(encodedHash, 'Strong-pass1')).toBe(true);
  });

  // A wrong password or an unknown account is a routine client mistake: no error line.
  it('returns false for an incorrect password or a missing hash without logging', async () => {
    const encodedHash = await passwords.hash('correct horse battery staple');

    await expect(passwords.verify(encodedHash, 'incorrect horse battery staple')).resolves.toBe(
      false,
    );
    await expect(passwords.verify(null, 'some password')).resolves.toBe(false);
    await expect(passwords.verify(undefined, 'some password')).resolves.toBe(false);
    expect(logger.error).not.toHaveBeenCalled();
  });

  // A stored hash Argon2 cannot read is our data problem; it must be visible, without the hash.
  it.each(['', 'not-a-hash', '$argon2id$invalid'])(
    'returns false for a malformed stored hash and logs it at error',
    async (encodedHash) => {
      await expect(passwords.verify(encodedHash, 'some password')).resolves.toBe(false);
      expect(logger.error).toHaveBeenCalledOnce();
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain('some password');
    },
  );
});
