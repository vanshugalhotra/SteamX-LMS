import type { AuthContext } from './auth-context.js';

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
      rateLimitSessionUserId?: Promise<string | undefined>;
    }
  }
}

export {};
