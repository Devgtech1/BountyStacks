import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { BountyBrowser } from '@/components/bounty/bounty-browser';
import { CoingeckoAttribution } from '@/components/coingecko/attribution';
import { getOpenBounties } from '@/lib/bounties';
import { formatUsd } from '@/lib/format';
import { getSolPrice } from '@/lib/pricing/sol';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explore bounties — BountyStacks',
  description: 'Every open bounty is already funded. Pick a task, do the work, and get paid in dollars on Solana devnet.',
};

export default async function BountiesPage() {
  const [bounties, price] = await Promise.all([getOpenBounties(), getSolPrice()]);
  const money = { usdPerSol: price.usd, cushion: price.cushion };

  return (
    <div className="shell py-10 md:py-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
            Open right now
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-[-.04em] sm:text-5xl">Explore bounties</h1>
          <p className="muted mt-3 max-w-xl text-sm leading-7">
            Real work, priced in dollars. Every bounty here is already funded, so you can start without wondering
            whether you will be paid.
          </p>
        </div>
        <Link href="/bounties/create" className="btn btn-primary shrink-0">
          Post a bounty <ArrowUpRight size={16} />
        </Link>
      </div>

      <div className="mt-8">
        <BountyBrowser bounties={bounties} money={money} searchable />
      </div>

      <p className="muted mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--green)' }} />
        {price.source === 'coingecko' ? (
          <>
            <span>
              1 SOL = {formatUsd(price.usd, 2)}
              {price.change24h !== null
                ? ` (${price.change24h >= 0 ? '+' : ''}${price.change24h.toFixed(1)}% today)`
                : ''}
            </span>
            <span aria-hidden="true">·</span>
            <CoingeckoAttribution />
          </>
        ) : (
          <>Live price feed unavailable — showing an indicative rate, not a live Coingecko quote.</>
        )}
      </p>
    </div>
  );
}
