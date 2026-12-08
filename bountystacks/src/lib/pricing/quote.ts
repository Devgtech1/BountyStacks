/**
 * Dollar Lock quote math, shared by the create form, the review screen and the
 * server so all three agree on the exact lamport amounts.
 *
 * Everything is integer arithmetic on the same numbers the program sees:
 * a dollar amount in cents and a SOL price in cents. No floating point ever
 * decides how much money moves.
 */

export const LAMPORTS_PER_SOL = 1_000_000_000n;

export type DollarQuote = {
  /** Advertised reward, in cents. */
  usdCents: number;
  /** SOL/USD at quote time, in cents per SOL. */
  priceCents: number;
  /** Volatility cushion, in basis points. */
  cushionBps: number;
  /** The worker's share at the quoted rate. */
  workerLamports: bigint;
  /** Total escrow: worker share plus cushion. */
  escrowLamports: bigint;
  /** The part of escrow that is cushion. */
  cushionLamports: bigint;
  /** Lowest payout the program will settle. */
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

  const workerLamports = (BigInt(usdCents) * LAMPORTS_PER_SOL) / BigInt(priceCents);
  if (workerLamports <= 0n) return null;

  const escrowLamports =
    (workerLamports * BigInt(10_000 + safeCushion) + 9_999n) / 10_000n;
  const floorLamports = (workerLamports * 10_000n) / BigInt(10_000 + safeCushion);

  return {
    usdCents,
    priceCents,
    cushionBps: safeCushion,
    workerLamports,
    escrowLamports,
    cushionLamports: escrowLamports - workerLamports,
    floorLamports,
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

/**
 * What the worker should receive if the work is accepted at `priceCents`.
 *
 * The dollar amount is re-priced at the settlement rate, then clamped to the
 * range the escrow was sized for: never below the cushion floor, never above
 * what is actually locked.
 */
export function payoutAtPrice(quote: DollarQuote, priceCents: number): bigint {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return quote.floorLamports;

  const atCurrent =
    (BigInt(quote.usdCents) * LAMPORTS_PER_SOL) / BigInt(Math.round(priceCents));

  if (atCurrent < quote.floorLamports) return quote.floorLamports;
  if (atCurrent > quote.escrowLamports) return quote.escrowLamports;
  return atCurrent;
}

/** Rebuild a quote from stored bounty fields without touching floats. */
export function quoteFromStored(input: {
  usdCents: number;
  priceCents: number;
  cushionBps: number;
}): DollarQuote | null {
  return quoteFromCents(input.usdCents, input.priceCents, input.cushionBps);
}
