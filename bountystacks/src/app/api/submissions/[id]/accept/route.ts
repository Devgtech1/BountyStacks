import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { db } from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/session';
import { solanaConnection } from '@/lib/solana/connection';
import { programId, verifyProgramTransaction } from '@/lib/solana/verify';
import { getSolPrice } from '@/lib/pricing/sol';
import { payoutAtPrice, quoteFromStored } from '@/lib/pricing/quote';
import { safeErrorMessage } from '@/lib/api/errors';

/**
 * On-chain CompletionRecord layout (Borsh, 8-byte discriminator first):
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

    const taskKey = new PublicKey(submission.bountyId);
    const [completionPda] = PublicKey.findProgramAddressSync(
      [Buffer.from('completion'), taskKey.toBuffer()],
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
    const usdCents = Number(data.readBigUInt64LE(120));
    const priceCents = Number(data.readBigUInt64LE(128));
    const cushionBps = data.readUInt16LE(136);
    const acceptedAt = Number(data.readBigInt64LE(138));
    const requirementsHash = data.subarray(146, 178).toString('hex');

    const escrow = submission.bounty.rewardLamports;
    const matches =
      task.equals(taskKey.toBuffer()) &&
      creator.equals(new PublicKey(session.wallet).toBuffer()) &&
      winner.equals(new PublicKey(submission.contributorWallet).toBuffer()) &&
      rewardPaid + refunded === escrow &&
      requirementsHash === submission.bounty.requirementsHash;

    if (!matches) {
      return NextResponse.json(
        { error: 'On-chain completion record does not match this submission.' },
        { status: 409 }
      );
    }

    let payoutPriceCents = priceCents;

    if (submission.bounty.usdCents > 0) {
      const stored = quoteFromStored({
        usdCents: submission.bounty.usdCents,
        priceCents: submission.bounty.priceCents,
        cushionBps: submission.bounty.cushionBps,
      });

      if (!stored) {
        return NextResponse.json({ error: 'The stored Dollar Lock quote is invalid.' }, { status: 409 });
      }

      const floor =
        (submission.bounty.workerLamports * 10_000n) /
        BigInt(10_000 + submission.bounty.cushionBps);

      if (rewardPaid < floor) {
        return NextResponse.json(
          { error: 'The on-chain payout is below the Dollar Lock floor.' },
          { status: 409 }
        );
      }

      // Re-price the promise at the server's own rate and require the payout to
      // land within 5%. This stops a creator from quietly underpaying a worker
      // by settling far below the live rate while staying above the floor.
      //
      // Skipped when Coingecko is unreachable: the on-chain floor still applies,
      // and comparing against a fallback constant would reject honest payouts.
      const live = await getSolPrice();

      if (live.source === 'coingecko') {
        const serverCents = Math.round(live.usd * 100);
        const expected = payoutAtPrice(stored, serverCents);
        const tolerance = expected / 20n;

        if (rewardPaid + tolerance < expected || rewardPaid > expected + tolerance) {
          return NextResponse.json(
            { error: 'The on-chain payout does not match the live Dollar Lock rate. Refresh and try again.' },
            { status: 409 }
          );
        }

        // Record which rate actually settled the work. The client sends the rate
        // it used; accept it only when it is close to the server's own quote.
        const claimed = body.payoutPriceCents;
        payoutPriceCents =
          typeof claimed === 'number' &&
          Number.isFinite(claimed) &&
          claimed > 0 &&
          Math.abs(claimed - serverCents) / serverCents <= 0.1
            ? Math.round(claimed)
            : serverCents;
      }
    } else if (rewardPaid !== escrow) {
      return NextResponse.json(
        { error: 'The on-chain payout does not match the escrowed reward.' },
        { status: 409 }
      );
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
          refundedLamports: refunded,
          usdCents,
          priceCents,
          payoutPriceCents,
          cushionBps,
          signature: body.txSignature,
          completedAt: new Date(acceptedAt * 1000),
          requirementsHash,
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
