import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db/prisma';
import { formatUsd, lamportsToSol, shortWallet } from '@/lib/format';
import { BountyActions } from '@/components/bounty/bounty-actions';
import { liveEscrowIds } from '@/lib/solana/escrow';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const bounty = await db.bounty
    .findUnique({ where: { id }, select: { title: true, summary: true } })
    .catch(() => null);

  if (!bounty) return { title: 'Bounty not found — BountyStacks' };

  return { title: `${bounty.title} — BountyStacks`, description: bounty.summary };
}

export default async function BountyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bounty = await db.bounty
    .findUnique({
      where: { id },
      include: { completion: { select: { signature: true, winnerWallet: true } } },
    })
    .catch(() => null);

  if (!bounty) notFound();

  // A bounty from an earlier program deployment can still sit in the database
  // while its escrow is no longer payable. Treat it as gone instead of showing
  // a page whose payout button could never succeed.
  const live = await liveEscrowIds([bounty.id]);
  if (live && !live.has(bounty.id)) notFound();

  const criteria = Array.isArray(bounty.acceptanceCriteria)
    ? (bounty.acceptanceCriteria as string[])
    : [];

  return (
    <div className="shell" style={{ padding: '48px 0 90px' }}>
      <div className="grid lg:grid-cols-[1.7fr_1fr] gap-6">
        <section className="space-y-4">
          <span className="text-xs font-bold" style={{ color: 'var(--green)' }}>
            {bounty.category.replace('_', ' ')}
          </span>
          <h1 className="text-3xl font-extrabold">{bounty.title}</h1>

          <div className="card p-6">
            <h2 className="font-bold">Description</h2>
            <p className="muted text-sm leading-7 mt-3 whitespace-pre-wrap">{bounty.description}</p>
          </div>

          <div className="card p-6">
            <h2 className="font-bold">Acceptance criteria</h2>
            <ol className="list-decimal ml-5 mt-3 space-y-2 text-sm muted">
              {criteria.map((criterion, index) => (
                <li key={index}>{criterion}</li>
              ))}
            </ol>
          </div>

          <div className="card p-6">
            <h2 className="font-bold">Rules</h2>
            <p className="muted text-sm leading-7 mt-3">
              One winner, paid in full. Only the creator can pick the winner. If the deadline passes with no
              submissions, the creator may reclaim the escrow. Once work has been submitted, the escrow stays locked
              until it is paid or a dispute is resolved.
            </p>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="card p-6">
            <span className="muted text-sm">Reward</span>
            {bounty.usdCents > 0 ? (
              <>
                <div className="text-3xl font-extrabold mt-2">
                  ${(bounty.usdCents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </div>
                <p className="muted text-xs mt-2">
                  Locked as {lamportsToSol(bounty.rewardLamports).toFixed(3)} SOL at{' '}
                  {formatUsd(bounty.priceCents / 100, 2)}/SOL when posted.
                </p>
                <p
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold"
                  style={{ background: 'var(--green-soft)', color: 'var(--green)' }}
                >
                  Funded on-chain
                </p>
                <p className="muted text-xs mt-3">
                  The escrow includes a {Math.round(bounty.cushionBps / 100)}% volatility buffer. The winner receives
                  the full {lamportsToSol(bounty.rewardLamports).toFixed(3)} SOL.
                </p>
              </>
            ) : (
              <div className="text-3xl font-extrabold mt-2">{lamportsToSol(bounty.rewardLamports)} SOL</div>
            )}
            <p className="muted text-xs mt-3">Creator: {shortWallet(bounty.creatorWallet)}</p>
            <p className="muted text-xs mt-2">Deadline: {bounty.deadline.toLocaleString()}</p>
            <p className="muted text-xs mt-2">{bounty.submissionCount} submissions so far</p>
            <a
              href={`https://explorer.solana.com/address/${bounty.id}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-xs font-semibold break-all"
              style={{ color: 'var(--green)' }}
            >
              Escrow account on Solana Explorer →
            </a>
            <p className="font-semibold text-sm mt-4">
              {bounty.status === 'OPEN'
                ? 'One winner gets the full reward.'
                : bounty.status === 'COMPLETED'
                  ? 'Paid out. The public receipt shows exactly what was sent.'
                  : 'Escrow was returned to the creator.'}
            </p>
          </div>

          <BountyActions
            bounty={{
              id: bounty.id,
              creatorWallet: bounty.creatorWallet,
              deadline: bounty.deadline.toISOString(),
              submissionCount: bounty.submissionCount,
              status: bounty.status,
              criteria,
            }}
          />

          <div className="card p-6">
            <h2 className="font-bold">Completion record</h2>
            {bounty.completion ? (
              <>
                <p className="muted text-sm mt-2">
                  Paid in full to {shortWallet(bounty.completion.winnerWallet)}.
                </p>
                <a
                  href={`https://explorer.solana.com/tx/${bounty.completion.signature}?cluster=devnet`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-xs font-semibold break-all"
                  style={{ color: 'var(--green)' }}
                >
                  View the payout transaction →
                </a>
              </>
            ) : (
              <p className="muted text-sm mt-2">Created when the creator picks a winner.</p>
            )}
            <Link href={`/verify?bountyId=${bounty.id}`} className="btn btn-secondary w-full mt-4">
              Verify on Solana
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
