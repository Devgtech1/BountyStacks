import { NextResponse } from 'next/server';
import { getSolPrice } from '@/lib/pricing/sol';

/**
 * Public price feed for the browser. It returns the same shape regardless of
 * whether Coingecko answered, and `source` says which one it was. The API key
 * stays in the server environment and is never included in this response.
 */
export const revalidate = 60;

export async function GET() {
  const price = await getSolPrice();

  return NextResponse.json(price, {
    headers: {
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=240',
    },
  });
}
