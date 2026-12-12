import { NextResponse } from 'next/server';
import { z } from 'zod';
import { PublicKey } from '@solana/web3.js';
import { db } from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/session';
import { solanaConnection } from '@/lib/solana/connection';
import { programId, verifyProgramTransaction } from '@/lib/solana/verify';
import { requirementsHash } from '@/lib/solana/requirements';
import { bountyPda } from '@/lib/solana/instructions';
import { getSolPrice } from '@/lib/pricing/sol';
import { quoteFromCents } from '@/lib/pricing/quote';
import { safeErrorMessage } from '@/lib/api/errors';

/**
 * On-chain bounty account layout (Borsh, 8-byte discriminator first):
 *   8 creator · 40 bounty_id · 48 requirements_hash · 80 reward_lamports
 *   88 worker_lamports · 96 usd_cents · 104 price_cents · 112 cushion_bps
 *   114 deadline · 122 submission_count · 126 status · 127 bump
 */
const BOUNTY_MIN_LEN = 128;

const schema = z.object({
  id: z.string(),
  bountyId: z.string().regex(/^\d+$/),
  title: z.string().min(5).max(100),
  summary: z.string().min(5).max(180),
  description: z.string().min(20).max(10_000),
  category: z.enum(['CODING', 'DESIGN', 'DOCS', 'BUG_FIX']),
  acceptanceCriteria: z.array(z.string().min(3).max(300)).min(1).max(20),
  deadline: z.string().datetime(),
  rewardLamports: z.string().regex(/^\d+$/),
  usdCents: z.number().int().min(500).max(100_000_000),
  priceCents: z.number().int().positive().max(100_000_000),
  cushionBps: z.number().int().min(600).max(2_000),
  txSignature: z.string().min(64).max(100),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Wallet sign-in required.' }, { status: 401 });

  try {
    const body = schema.parse(await req.json());
    const creator = new PublicKey(session.wallet);
    const bountyId = BigInt(body.bountyId);
    const expectedPda = bountyPda(creator, bountyId);

    if (!expectedPda.equals(new PublicKey(body.id))) {
      return NextResponse.json(
        { error: 'The bounty account does not match this wallet and bounty id.' },
        { status: 409 }
      );
    }

    // The dollar target, the SOL quote and the volatility buffer must produce
    // exactly the escrow that was funded. This is what stops a poster from
    // advertising a generous dollar reward while locking almost nothing.
    const quote = quoteFromCents(body.usdCents, body.priceCents, body.cushionBps);
    if (!quote || quote.escrowLamports !== BigInt(body.rewardLamports)) {
      return NextResponse.json(
        { error: 'The locked amount does not match the dollar quote.' },
        { status: 409 }
      );
    }

    await verifyProgramTransaction(body.txSignature, session.wallet, expectedPda);

    const account = await solanaConnection.getAccountInfo(expectedPda, 'confirmed');
    if (!account || !account.owner.equals(programId()) || account.data.length < BOUNTY_MIN_LEN) {
      return NextResponse.json(
        { error: 'Bounty escrow account was not found on the configured Solana program.' },
        { status: 409 }
      );
    }

    const data = account.data;
    const storedCreator = data.subarray(8, 40);
    const storedId = data.readBigUInt64LE(40);
    const storedReward = data.readBigUInt64LE(80);
    const storedDeadline = Number(data.readBigInt64LE(114));
    const status = data[126];

    if (
      !storedCreator.equals(creator.toBuffer()) ||
      storedId !== bountyId ||
      storedReward !== BigInt(body.rewardLamports) ||
      storedDeadline !== Math.floor(new Date(body.deadline).getTime() / 1000) ||
      status !== 0
    ) {
      return NextResponse.json(
        { error: 'On-chain bounty details do not match the submitted details.' },
        { status: 409 }
      );
    }

    // Reject a quote that is wildly different from the live rate. The client
    // always quotes from `/api/price`; this catches a hand-crafted transaction
    // that tries to advertise a dollar reward at a misleading SOL price.
    //
    // The check only runs when Coingecko actually answered. If the feed is down
    // the app falls back to a cached constant, and comparing a real quote with a
    // constant would reject honest posts for no security benefit.
    const live = await getSolPrice();
    const liveCents = Math.round(live.usd * 100);

    if (
      live.source === 'coingecko' &&
      liveCents > 0 &&
      Math.abs(body.priceCents - liveCents) / liveCents > 0.4
    ) {
      return NextResponse.json(
        { error: 'The quoted SOL price is too far from the live rate. Refresh and post again.' },
        { status: 409 }
      );
    }

    const bounty = await db.bounty.create({
      data: {
        id: body.id,
        onChainTaskId: bountyId.toString(),
        creatorWallet: session.wallet,
        title: body.title,
        summary: body.summary,
        description: body.description,
        category: body.category,
        acceptanceCriteria: body.acceptanceCriteria,
        requirementsHash: requirementsHash(body.description, body.acceptanceCriteria),
        rewardLamports: BigInt(body.rewardLamports),
        workerLamports: quote.workerLamports,
        usdCents: body.usdCents,
        priceCents: body.priceCents,
        cushionBps: body.cushionBps,
        deadline: new Date(storedDeadline * 1000),
      },
    });

    return NextResponse.json(
      { id: bounty.id, title: bounty.title, transaction: body.txSignature },
      { status: 201 }
    );
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'This bounty was already saved.' }, { status: 409 });
    }

    const message = safeErrorMessage(error, 'Could not save the bounty. Please try again.');
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
