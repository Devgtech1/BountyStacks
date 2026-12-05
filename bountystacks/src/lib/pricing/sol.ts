/**
 * Server-only SOL/USD pricing backed by the Coingecko API.
 *
 * The API key must never reach the browser. This module is imported only by
 * server components and route handlers, and the key travels as a request
 * header (never a query string), so it cannot leak through client bundles,
 * `Referer` headers or proxy access logs.
 *
 * Every read has a documented fallback: if Coingecko is unreachable or the key
 * is missing the app keeps working and says so, instead of showing a blank
 * price or inventing one silently. `source` tells the caller which happened.
 */

const DEFAULT_BASE = 'https://api.coingecko.com/api/v3';

/** Last-resort price used only when Coingecko cannot be reached at all. */
const FALLBACK_USD = 71.2;
/** Typical seven-day move for SOL, used when the chart endpoints fail. */
const FALLBACK_CUSHION = 0.12;

const MIN_CUSHION = 0.06;
const MAX_CUSHION = 0.20;
const TIMEOUT_MS = 6000;

export type PriceSource = 'coingecko' | 'fallback';

export type SolPrice = {
  /** Spot price of one SOL in US dollars. */
  usd: number;
  /** Percent change over the last 24 hours, when Coingecko reports it. */
  change24h: number | null;
  /** Fraction of the prize to lock on top, so a normal dip cannot shortchange a worker. */
  cushion: number;
  source: PriceSource;
  /** When this value was fetched (cached for up to a minute). */
  updatedAt: string;
};

function baseUrl(): string {
  return (process.env.COINGECKO_API_BASE || DEFAULT_BASE).replace(/\/+$/, '');
}

function authHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY?.trim();
  return key ? { 'x-cg-demo-api-key': key } : {};
}

async function getJson<T>(path: string, revalidate: number): Promise<T> {
  const response = await fetch(`${baseUrl()}${path}`, {
    headers: authHeaders(),
    next: { revalidate },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`Coingecko ${path.split('?')[0]} responded ${response.status}`);

  return (await response.json()) as T;
}

type SimplePrice = Record<string, { usd?: number; usd_24h_change?: number }>;
type MarketChart = { prices?: [number, number][] };

/** Collapse hourly points into daily closes so volatility is measured per day. */
function dailyCloses(prices: [number, number][]): number[] {
  const closes: number[] = [];

  for (let index = 23; index < prices.length; index += 24) {
    const value = Number(prices[index]?.[1]);
    if (Number.isFinite(value) && value > 0) closes.push(value);
  }

  const last = Number(prices[prices.length - 1]?.[1]);
  if (Number.isFinite(last) && last > 0 && closes[closes.length - 1] !== last) closes.push(last);

  return closes;
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Size the buffer from recent volatility rather than a fixed number.
 *
 * Daily log-returns give a one-day sigma; scaling by √7 gives the dispersion of
 * a seven-day move, so a one-sigma buffer covers an ordinary week without
 * making posters over-collateralise by a third. The result is clamped and
 * rounded to a whole percent so the UI stays legible.
 */
export function cushionFromPrices(prices: [number, number][]): number {
  const closes = dailyCloses(prices);
  if (closes.length < 4) return FALLBACK_CUSHION;

  const returns = closes.slice(1).map((close, index) => Math.log(close / closes[index]));
  const sigma = standardDeviation(returns);
  if (!Number.isFinite(sigma) || sigma <= 0) return FALLBACK_CUSHION;

  const raw = sigma * Math.sqrt(7) * 1.1;
  return Math.min(MAX_CUSHION, Math.max(MIN_CUSHION, Math.round(raw * 100) / 100));
}

export async function getSolPrice(): Promise<SolPrice> {
  const [spot, chart] = await Promise.allSettled([
    getJson<SimplePrice>('/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true', 60),
    getJson<MarketChart>('/coins/solana/market_chart?vs_currency=usd&days=7', 1800),
  ]);

  if (spot.status === 'rejected') console.warn('Coingecko spot price unavailable:', spot.reason instanceof Error ? spot.reason.message : 'unknown error');
  if (chart.status === 'rejected') console.warn('Coingecko chart unavailable:', chart.reason instanceof Error ? chart.reason.message : 'unknown error');

  const usd = spot.status === 'fulfilled' ? Number(spot.value?.solana?.usd) : Number.NaN;
  const change = spot.status === 'fulfilled' ? Number(spot.value?.solana?.usd_24h_change) : Number.NaN;
  const priced = Number.isFinite(usd) && usd > 0;

  return {
    usd: priced ? usd : FALLBACK_USD,
    change24h: Number.isFinite(change) ? change : null,
    cushion: chart.status === 'fulfilled' ? cushionFromPrices(chart.value.prices ?? []) : FALLBACK_CUSHION,
    source: priced ? 'coingecko' : 'fallback',
    updatedAt: new Date().toISOString(),
  };
}
