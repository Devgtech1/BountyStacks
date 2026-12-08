import { db } from '@/lib/db/prisma';
import type { BountyCardData } from '@/components/bounty/bounty-card';

/** Open bounties for the Explore page and the landing preview. */
export async function getOpenBounties(take = 30): Promise<BountyCardData[]> {
  try {
    const rows = await db.bounty.findMany({
      // Only Dollar Lock bounties belong here: they carry a dollar quote and a
      // funded worker share. Older SOL-only tasks stay reachable by their URL.
      where: { status: 'OPEN', usdCents: { gt: 0 } },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return rows.map((bounty) => ({
      id: bounty.id,
      title: bounty.title,
      summary: bounty.summary,
      category: bounty.category,
      rewardSol: Number(bounty.rewardLamports) / 1e9,
      workerSol: Number(bounty.workerLamports) / 1e9,
      usdCents: bounty.usdCents,
      cushionBps: bounty.cushionBps,
      deadline: bounty.deadline.toISOString(),
      submissionCount: bounty.submissionCount,
    }));
  } catch {
    return [];
  }
}
