/**
 * Dollar quote math, shared by the create form and the server so both agree on
 * the exact lamport amount.
 *
 * Everything is integer arithmetic: a dollar amount in cents and a SOL price in
 * cents. No floating point ever decides how much money moves.
 *
 * The dollar amount the poster types is the value of the escrow, not an extra
 * amount on top of it. A slice of that escrow is the volatility buffer: if SOL
 * falls before the winner is paid, the buffer is what keeps the payout close to
 * the protected floor. The winner always receives the entire escrow.
 */

export const LAMPORTS_PER_SOL = 1_000_000_000n;

export type DollarQuote = {
  /** The dollar value locked in escrow, in cents. */
  usdCents: number;
  /** SOL/USD at quote time, in cents per SOL. */
  priceCents: number;
  /** Volatility buffer, in basis points of the escrow. */
  cushionBps: number;
  /** The whole escrow, paid to the winner. */
  escrowLamports: bigint;
  /** The slice of the escrow that covers a price fall. */
  cushionLamports: bigint;
  /** The dollar target the buffer is sized to protect. */
  workerLamports: bigint;
  /** Lowest payout the buffer is sized for. */
  floorLamports: bigint;
};

export function quoteFromCents(
  usdCents: number,
  priceCents: number,
  cushionBps: number
): DollarQuote | null {
  if (!Number.isInteger(usdCents) || usdCents <= 0) return null;
  if (!Number.isInteger(priceCents) || priceCents <= 0) return null;

  const safeCushion = Math.min(5_000, Math.max(0, Math.round(cushionBps)));

  const escrowLamports = (BigInt(usdCents) * LAMPORTS_PER_SOL) / BigInt(priceCents);
  if (escrowLamports <= 0n) return null;

  const cushionLamports =
    (escrowLamports * BigInt(safeCushion) + 9_999n) / 10_000n;
  const workerLamports = escrowLamports - cushionLamports;

  return {
    usdCents,
    priceCents,
    cushionBps: safeCushion,
    escrowLamports,
    cushionLamports,
    workerLamports,
    floorLamports: workerLamports,
  };
}

export function quoteBounty(usd: number, usdPerSol: number, cushion: number): DollarQuote | null {
  if (!Number.isFinite(usd) || usd <= 0) return null;
  if (!Number.isFinite(usdPerSol) || usdPerSol <= 0) return null;
  if (!Number.isFinite(cushion)) return null;

  return quoteFromCents(
    Math.round(usd * 100),
    Math.round(usdPerSol * 100),
    Math.round(cushion * 10_000)
  );
}
