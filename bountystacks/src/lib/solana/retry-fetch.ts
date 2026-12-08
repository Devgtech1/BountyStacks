/**
 * Devnet RPC calls sometimes fail at the socket level (`fetch failed`,
 * `EAI_AGAIN`, a dropped keep-alive connection) or hang without ever answering.
 * Both are transient: the same request succeeds a moment later. Each attempt is
 * capped with a timeout and retried with a short backoff, so a payout flow does
 * not die on a network blip.
 *
 * Retrying is safe here: a Solana transaction is identified by its signature,
 * so resending the same signed transaction cannot execute it twice.
 */
const ATTEMPT_TIMEOUT_MS = 12_000;
const DEFAULT_ATTEMPTS = 5;

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  attempts = DEFAULT_ATTEMPTS
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const timeout = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;

    try {
      return await fetch(input, { ...init, signal });
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      // 300ms, 600ms, 1.2s, 2s between tries.
      await new Promise((resolve) => setTimeout(resolve, Math.min(300 * 2 ** (attempt - 1), 2000)));
    }
  }

  throw lastError;
}
