/** Allocates unique SteamX IDs by retrying only collisions on the ID constraint. */
import { randomInt } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { isSteamxIdUniqueViolation } from '../../common/errors/prisma-error.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { buildSteamxId } from './steamx-id.js';

const MAX_STEAMX_ID_ATTEMPTS = 3;

/** Retries account creation only when the generated SteamX ID collides. */
@Injectable()
export class SteamxIdService {
  /**
   * Generates a candidate and reruns the operation on SteamX ID uniqueness conflicts.
   * Other database errors propagate; exhaustion throws STEAMX_ID_UNAVAILABLE.
   * @param identity School code and account name used to build the candidate.
   * @param run Operation to retry with a candidate ID.
   * @returns The result of the first successful operation.
   * @throws ConflictException after all candidate attempts collide on SteamX ID.
   */
  async withUniqueSteamxId<T>(
    identity: { schoolCode: string; name: string },
    run: (steamxId: string) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < MAX_STEAMX_ID_ATTEMPTS; attempt += 1) {
      const candidate = this.generateCandidate(identity.schoolCode, identity.name);
      try {
        return await run(candidate);
      } catch (error) {
        // Retrying other unique constraints could hide a real conflict unrelated to ID generation.
        if (!isSteamxIdUniqueViolation(error)) {
          throw error;
        }
      }
    }
    throw new ConflictException(API_ERROR.STEAMX_ID_UNAVAILABLE);
  }

  /** Builds one SteamX ID candidate from the school code and account name. */
  private generateCandidate(schoolCode: string, name: string): string {
    return buildSteamxId(schoolCode, name, randomInt);
  }
}
