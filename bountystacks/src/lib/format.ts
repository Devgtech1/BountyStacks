export const shortWallet = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;
export const lamportsToSol = (lamports: bigint | number) => Number(lamports) / 1_000_000_000;
export const solToLamports = (sol: number) => BigInt(Math.round(sol * 1_000_000_000));

/** "$250" by default, "$9.55" when cents matter. */
export const formatUsd = (value: number, decimals = 0) =>
  value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

/** 0.12 → "12%" */
export const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Trim trailing zeros so 3.9326 reads as "3.93" but 1.5 stays "1.5". */
export const formatSol = (value: number, decimals = 2) =>
  value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
