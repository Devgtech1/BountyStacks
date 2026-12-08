import { TransactionCheckError } from '@/lib/solana/verify';

/**
 * Errors that are written for the user and safe to return verbatim.
 * Everything else (RPC, database, decoding) is logged and replaced with a
 * generic sentence so infrastructure details never reach a browser.
 */
export class UserFacingError extends Error {}

export function safeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof UserFacingError || error instanceof TransactionCheckError) {
    return error.message;
  }

  console.error('[api] unexpected failure:', error);
  return fallback;
}
