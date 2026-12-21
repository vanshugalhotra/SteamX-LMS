/** Provides the shared Argon2 password hash and verification policy. */
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';
import type { Algorithm, Version } from '@node-rs/argon2';
import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { assertPasswordPolicy } from '../../common/validators/password-policy.js';

const ARGON2ID_ALGORITHM: Algorithm = 2;
const ARGON2_VERSION_19: Version = 1;
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID_ALGORITHM,
  version: ARGON2_VERSION_19,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;
const DUMMY_PASSWORD = 'steamx-invalid-user-dummy-password';

// Reuse one expensive hash so unknown users still incur the normal password verification cost.
// Without it, unknown IDs would skip Argon2 work and could be identified by faster login responses.
let dummyHashPromise: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  dummyHashPromise ??= argonHash(DUMMY_PASSWORD, ARGON2_OPTIONS);
  return dummyHashPromise;
}

/**
 * Centralizes Argon2 hashing and keeps failed-login work comparable for unknown accounts.
 * A wrong password is a normal `false` and is never logged here. Argon2 throwing means a corrupt
 * stored hash or a broken native module, so that is logged at error; the caller still gets `false`.
 */
@Injectable()
export class PasswordService implements OnModuleInit {
  // Optional only so test fixtures and the seed script can hash with `new PasswordService()`;
  // Nest always injects it.
  constructor(@Optional() private readonly logger?: PinoLogger) {
    this.logger?.setContext(PasswordService.name);
  }

  /** Precomputes the dummy hash used to keep unknown-account verification work comparable. */
  async onModuleInit(): Promise<void> {
    await getDummyHash();
  }

  /**
   * The only way production code hashes a password being set (create, reset, change, setup),
   * so no account can skip the policy.
   * @throws PasswordPolicyError (400 PASSWORD_POLICY) when the password breaks the policy.
   */
  async hashNewPassword(password: string, steamxId: string): Promise<string> {
    assertPasswordPolicy(password, steamxId);
    return this.hash(password);
  }

  /** Hashes without a policy check. Only for test fixtures and the testing seed. */
  hash(password: string): Promise<string> {
    return argonHash(password, ARGON2_OPTIONS);
  }

  /** Returns false for absent, malformed, or unverifiable hashes after dummy verification work. */
  async verify(encodedHash: string | null | undefined, password: string): Promise<boolean> {
    if (typeof encodedHash !== 'string') {
      await this.verifyDummy(password);
      return false;
    }
    if (!encodedHash.startsWith('$argon2id$')) {
      this.logger?.error('Stored password hash is not Argon2id; the account cannot log in');
      await this.verifyDummy(password);
      return false;
    }

    try {
      return await argonVerify(encodedHash, password);
    } catch (error) {
      // The error text comes from the Argon2 library and never contains the hash or the password.
      this.logger?.error({ err: error }, 'Password verification failed unexpectedly');
      await this.verifyDummy(password);
      return false;
    }
  }

  /** Performs a verification against the shared dummy hash without exposing its result. */
  private async verifyDummy(password: string): Promise<void> {
    try {
      await argonVerify(await getDummyHash(), password);
    } catch (error) {
      this.logger?.error({ err: error }, 'Dummy password verification failed unexpectedly');
    }
  }
}
