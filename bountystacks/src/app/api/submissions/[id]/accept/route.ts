import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { db } from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/session';
import { solanaConnection } from '@/lib/solana/connection';
import { programId, verifyProgramTransaction } from '@/lib/solana/verify';
import { getSolPrice } from '@/lib/pricing/sol';
import { safeErrorMessage } from '@/lib/api/errors';

/**
 * On-chain completion record layout (Borsh, 8-byte discriminator first):
 *   8 task · 40 creator · 72 winner · 104 reward_paid · 112 refunded
 *   120 usd_cents · 128 price_cents · 136 cushion_bps · 138 accepted_at
 *   146 requirements_hash · 178 bump
 */
const COMPLETION_MIN_LEN = 179;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Wallet sign-in required.' }, { status: 401 });

  const { id } = await params;

  try {
    const body = (await req.json()) as {
      txSignature?: string;
      checkedCriteria?: boolean[];
      payoutPriceCents?: number;
    };

    if (
      !body.txSignature ||
      !Array.isArray(body.checkedCriteria) ||
      body.checkedCriteria.length === 0 ||
      body.checkedCriteria.some((value) => value !== true)
    ) {
      return NextResponse.json(
        { error: 'Every acceptance criterion must be confirmed before acceptance.' },
        { status: 400 }
      );
    }

    const submission = await db.submission.findUnique({ where: { id }, include: { bounty: true } });
    if (!submission) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });

    if (submission.bounty.creatorWallet !== session.wallet) {
      return NextResponse.json(
        { error: 'Only this bounty creator can accept a submission.' },
        { status: 403 }
      );
    }

    const criteria = Array.isArray(submission.bounty.acceptanceCriteria)
      ? submission.bounty.acceptanceCriteria
      : [];

    if (body.checkedCriteria.length !== criteria.length) {
      return NextResponse.json(
        { error: 'Every published acceptance criterion must be checked.' },
        { status: 400 }
      );
    }

    if (submission.status !== 'SUBMITTED' || submission.bounty.status !== 'OPEN') {
      return NextResponse.json(
        { error: 'This submission or bounty is no longer open.' },
        { status: 409 }
      );
    }

    const bountyKey = new PublicKey(submission.bountyId);
    const [completionPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('completion'), bountyKey.toBuffer()],
      programId()
    );

    await verifyProgramTransaction(body.txSignature, session.wallet, completionPda);

    const record = await solanaConnection.getAccountInfo(completionPda, 'confirmed');
    if (!record || !record.owner.equals(programId()) || record.data.length < COMPLETION_MIN_LEN) {
      return NextResponse.json({ error: 'On-chain completion record was not found.' }, { status: 409 });
    }

    const data = record.data;
    const task = data.subarray(8, 40);
    const creator = data.subarray(40, 72);
    const winner = data.subarray(72, 104);
    const rewardPaid = data.readBigUInt64LE(104);
    const refunded = data.readBigUInt64LE(112);
    const acceptedAt = Number(data.readBigInt64LE(138));

    const escrow = submission.bounty.rewardLamports;
    const matches =
      task.equals(bountyKey.toBuffer()) &&
      creator.equals(new PublicKey(session.wallet).toBuffer()) &&
      winner.equals(new PublicKey(submission.contributorWallet).toBuffer()) &&
      refunded === 0n &&
      rewardPaid === escrow;

    if (!matches) {
      return NextResponse.json(
        { error: 'On-chain completion record does not match this submission.' },
        { status: 409 }
      );
    }

    // The payout rate is only a display figure. Prefer the server's own live
    // quote; fall back to the poster's quote when Coingecko is unreachable.
    let payoutPriceCents = submission.bounty.priceCents;

    const live = await getSolPrice();
    if (live.source === 'coingecko' && live.usd > 0) {
      payoutPriceCents = Math.round(live.usd * 100);
    } else if (
      typeof body.payoutPriceCents === 'number' &&
      Number.isFinite(body.payoutPriceCents) &&
      body.payoutPriceCents > 0
    ) {
      payoutPriceCents = Math.round(body.payoutPriceCents);
    }

    await db.$transaction([
      db.submission.update({
        where: { id },
        data: { status: 'ACCEPTED', reviewedAt: new Date(acceptedAt * 1000) },
      }),
      db.submission.updateMany({
        where: { bountyId: submission.bountyId, id: { not: id }, status: 'SUBMITTED' },
        data: { status: 'REJECTED', reviewedAt: new Date(acceptedAt * 1000) },
      }),
      db.bounty.update({
        where: { id: submission.bountyId },
        data: { status: 'COMPLETED' },
      }),
      db.completion.create({
        data: {
          bountyId: submission.bountyId,
          winnerWallet: submission.contributorWallet,
          rewardLamports: rewardPaid,
          refundedLamports: 0n,
          usdCents: submission.bounty.usdCents,
          priceCents: submission.bounty.priceCents,
          payoutPriceCents,
          cushionBps: submission.bounty.cushionBps,
          signature: body.txSignature,
          completedAt: new Date(acceptedAt * 1000),
          requirementsHash: submission.bounty.requirementsHash,
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      completionPda: completionPda.toBase58(),
      signature: body.txSignature,
    });
  } catch (error) {
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Could not verify the acceptance right now. Please try again.') },
      { status: 400 }
    );
  }
}
