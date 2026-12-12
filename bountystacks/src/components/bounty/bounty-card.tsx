import Link from 'next/link';
import { ArrowUpRight, Clock3, LockKeyhole } from 'lucide-react';
import { formatPercent, formatSol, formatUsd } from '@/lib/format';

export type BountyCardData = {
  id: string;
  title: string;
  summary: string;
  category: string;
  /** Total escrow in SOL, used when a bounty predates dollar pricing. */
  rewardSol: number;
  /** The worker's share at the quoted rate. */
  workerSol?: number;
  /** The advertised dollar reward, in cents. */
  usdCents?: number;
  /** The cushion this bounty locked, in basis points. */
  cushionBps?: number;
  deadline: string;
  submissionCount: number;
};

/** Enough to show a dollar price and the protection it gets. */
export type MoneyContext = {
  usdPerSol: number;
  /** Fraction of the reward locked on top, derived from recent volatility. */
  cushion: number;
};

const categoryClass: Record<string, string> = {
  CODING: 'bg-blue-500/10 text-blue-600',
  DESIGN: 'bg-violet-500/10 text-violet-600',
  DOCS: 'bg-amber-500/10 text-amber-700',
  BUG_FIX: 'bg-rose-500/10 text-rose-600',
};

export function BountyCard({ bounty, money }: { bounty: BountyCardData; money?: MoneyContext }) {
  const daysLeft = Math.max(0, Math.ceil((new Date(bounty.deadline).getTime() - Date.now()) / 86_400_000));
  const usd =
    bounty.usdCents && bounty.usdCents > 0
      ? bounty.usdCents / 100
      : money
        ? bounty.rewardSol * money.usdPerSol
        : null;
  const workerSol = bounty.workerSol && bounty.workerSol > 0 ? bounty.workerSol : bounty.rewardSol;
  // Only a stored quote has a real cushion; a legacy SOL bounty does not.
  const cushion = bounty.cushionBps && bounty.cushionBps > 0 ? bounty.cushionBps / 10_000 : null;

  return (
    <article className="card flex flex-col gap-3.5 p-5" style={{ minHeight: 208 }}>
      <div className="flex items-center justify-between gap-2.5">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${categoryClass[bounty.category] || 'bg-gray-500/10'}`}>
          {bounty.category.replace('_', ' ')}
        </span>
        <span className="muted flex items-center gap-1 text-xs">
          <Clock3 size={13} /> {daysLeft === 0 ? 'closes today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
        </span>
      </div>

      <div>
        <h3 className="text-lg font-bold">{bounty.title}</h3>
        <p className="muted mt-2 line-clamp-2 text-sm leading-6">{bounty.summary}</p>
      </div>

      <div className="mt-auto">
        {usd === null ? (
          <span className="rounded-lg px-3 py-2 font-bold" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
            {bounty.rewardSol.toLocaleString()} SOL
          </span>
        ) : (
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-[-.03em]">{formatUsd(usd)}</span>
            <span className="muted text-xs">≈ {formatSol(workerSol)} SOL locked</span>
          </div>
        )}
        {cushion ? (
          <span
            className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold"
            style={{ background: 'var(--green-soft)', color: 'var(--green)' }}
          >
            <LockKeyhole size={11} /> {formatPercent(cushion)} buffer inside
          </span>
        ) : null}
      </div>

      <div className="muted flex items-center justify-between text-xs">
        <span>{bounty.submissionCount} submission{bounty.submissionCount === 1 ? '' : 's'}</span>
        <Link className="flex items-center gap-1 text-sm font-bold" style={{ color: 'var(--green)' }} href={`/bounties/${bounty.id}`}>
          View bounty <ArrowUpRight size={15} />
        </Link>
      </div>
    </article>
  );
}
