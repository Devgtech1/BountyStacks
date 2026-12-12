import { db } from '@/lib/db/prisma';
import type { BountyCardData } from '@/components/bounty/bounty-card';
import { liveEscrowIds } from '@/lib/solana/escrow';

/** Open bounties for the Explore page and the landing preview. */
export async function getOpenBounties(take = 30): Promise<BountyCardData[]> {
  try {
    const rows = await db.bounty.findMany({
      // Only Dollar Lock bounties belong here: they carry a dollar quote and a
      // funded escrow. Older SOL-only tasks stay reachable by their URL.
      where: { status: 'OPEN', usdCents: { gt: 0 } },
      orderBy: { createdAt: 'desc' },
      take,
    });

    // Drop rows from an earlier program deployment: their escrow account is no
    // longer owned by the running program, so it could never pay a winner.
    const live = await liveEscrowIds(rows.map((bounty) => bounty.id));
    const visible = live ? rows.filter((bounty) => live.has(bounty.id)) : rows;

    return visible.map((bounty) => ({
      id: bounty.id,
      title: bounty.title,
      summary: bounty.summary,
      category: bounty.category,
      rewardSol: Number(bounty.rewardLamports) / 1e9,
      workerSol: Number(bounty.rewardLamports) / 1e9,
      usdCents: bounty.usdCents,
      cushionBps: bounty.cushionBps,
      deadline: bounty.deadline.toISOString(),
      submissionCount: bounty.submissionCount,
    }));
  } catch {
    return [];
  }
}
