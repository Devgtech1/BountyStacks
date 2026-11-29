import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db/prisma';
import { PublicKey } from '@solana/web3.js';

const schema = z.object({ wallet: z.string().min(32).max(64) });

export async function POST(req: Request) {
  let wallet: string;

  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Wallet address is missing or malformed.' }, { status: 400 });
    }

    wallet = parsed.data.wallet;

    try {
      new PublicKey(wallet);
    } catch {
      return NextResponse.json({ error: 'The connected wallet address is not a valid Solana public key.' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request. Please reconnect your wallet and try again.' }, { status: 400 });
  }

  const nonce = randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  try {
    await db.walletNonce.upsert({
      where: { walletAddress: wallet },
      create: { walletAddress: wallet, nonce, expiresAt },
      update: { nonce, expiresAt },
    });
  } catch (error) {
    // Keep infrastructure details in server logs; never expose database credentials.
    console.error('[auth/challenge] Failed to store wallet nonce:', error);
    return NextResponse.json(
      { error: 'Wallet sign-in service is temporarily unavailable. The server could not save your sign-in request. Please try again later.' },
      { status: 503 }
    );
  }

  return NextResponse.json({
    message: `Sign in to BountyStacks on Solana Devnet.\\nWallet: ${wallet}\\nNonce: ${nonce}\\nThis signature will not send a transaction.`,
  });
}
