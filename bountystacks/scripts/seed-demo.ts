/**
 * Seed an open demo bounty through the public API.
 *
 *   npx tsx scripts/seed-demo.ts          # demo 0 (default)
 *   npx tsx scripts/seed-demo.ts 1        # demo 1
 *   npx tsx scripts/seed-demo.ts 2        # demo 2
 *   APP_URL=https://bountystacks.vercel.app npx tsx scripts/seed-demo.ts 1
 *
 * Locks the reward in escrow on devnet, so only run it with devnet SOL.
 */
import { readFileSync } from 'node:fs';
import {
  Connection,
  Keypair,
  Transaction,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { fetchWithRetry } from '../src/lib/solana/retry-fetch';

for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const match = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/);
  if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
}

const BASE = process.env.APP_URL || 'http://localhost:3000';
const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const connection = new Connection(RPC, {
  commitment: 'confirmed',
  fetch: fetchWithRetry as unknown as typeof fetch,
});

type Demo = {
  title: string;
  summary: string;
  description: string;
  criteria: string[];
  category: 'CODING' | 'DESIGN' | 'DOCS' | 'BUG_FIX';
  usd: number;
  /** Days from now. */
  days: number;
};

const DEMOS: Demo[] = [
  {
    title: 'Countdown timer component for bounty deadlines',
    summary: 'Dependency-free React countdown with an accessible expired state.',
    description:
      'Build a small React component that shows a live countdown to a bounty deadline. It should update every second, format the remaining time as days/hours/minutes/seconds, and render a clear "expired" state. Keep it dependency-free and accessible.',
    criteria: [
      'Renders days, hours, minutes and seconds',
      'Updates every second without leaking timers',
      'Shows a clear expired state at zero',
      'Keyboard and screen-reader friendly',
    ],
    category: 'CODING',
    usd: 25,
    days: 30,
  },
  {
    title: 'Poster-style hero for a community garden',
    summary: 'One bold poster hero, delivered as a React section plus a design file.',
    description:
      'Design a poster-style hero section for a neighbourhood community garden. Show the growing season, a clear call to volunteer, and a single fresh photograph. Deliver a Figma frame and a responsive React section that matches it, with mobile and desktop layouts.',
    criteria: [
      'Clear headline and a single call to action',
      'Looks right at 390px, 768px and 1440px',
      'Contrast passes WCAG AA for body text',
      'Images are compressed and lazy-loaded',
    ],
    category: 'DESIGN',
    usd: 40,
    days: 21,
  },
  {
    title: 'Write the README for a small open-source CLI',
    summary: 'A friendly README that gets a newcomer from install to first command.',
    description:
      'Take a small open-source command line tool and write its README. Cover what it does, install, a five minute quick start, the three most useful commands, and how to contribute. Plain language, no marketing filler, short code blocks that copy and paste cleanly.',
    criteria: [
      'Install and first command fit above the fold',
      'Every code block runs exactly as written',
      'No unexplained jargon',
      'Includes a short contribution section',
    ],
    category: 'DOCS',
    usd: 15,
    days: 14,
  },
  {
    title: 'Fix a broken link and two typos in the docs',
    summary: 'Small, careful cleanup: one dead link and two spelling mistakes.',
    description:
      'Our docs site has one link that points at a page that no longer exists and two spelling mistakes a reader reported. Find them, fix them, and include a before and after in your submission. No redesign, no rewrites.',
    criteria: [
      'The dead link goes somewhere useful',
      'Both typos are fixed',
      'Submission lists what changed',
    ],
    category: 'BUG_FIX',
    usd: 8,
    days: 10,
  },
];

async function login(keypair: Keypair): Promise<string> {
  const wallet = keypair.publicKey.toBase58();
  const challenge = (await fetch(`${BASE}/api/auth/challenge`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wallet }),
  }).then((response) => response.json())) as { message?: string; error?: string };

  if (!challenge.message) throw new Error(`challenge failed: ${challenge.error ?? 'unknown'}`);

  const signature = nacl.sign.detached(new TextEncoder().encode(challenge.message), keypair.secretKey);
  const verified = await fetch(`${BASE}/api/auth/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wallet, message: challenge.message, signature: bs58.encode(signature) }),
  });

  if (!verified.ok) throw new Error(`sign-in failed: ${await verified.text()}`);

  const raw = verified.headers.getSetCookie?.() ?? [verified.headers.get('set-cookie') ?? ''];
  return raw
    .map((entry) => entry.split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function main() {
  const { createTaskInstruction, taskPda } = await import('../src/lib/solana/instructions');
  const { requirementsMessage, sha256Bytes } = await import('../src/lib/solana/hash');
  const { quoteBounty } = await import('../src/lib/pricing/quote');

  const index = Number(process.argv[2] ?? 0);
  const demo = DEMOS[index];

  if (!demo) {
    throw new Error(
      `Unknown demo "${process.argv[2]}". Available:\n${DEMOS.map((entry, i) => `  ${i}  $${entry.usd}  ${entry.title}`).join('\n')}`
    );
  }

  const creator = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(readFileSync(process.env.CREATOR_KEYPAIR || '.devnet/creator.json', 'utf8')) as number[]
    )
  );

  const cookie = await login(creator);
  if (!cookie) throw new Error('sign-in did not return a session cookie');

  const { title, summary, description, criteria, category } = demo;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + demo.days * 24 * 60 * 60);
  // A numeric id is enough; Date.now() collides when seeds run back to back.
  const taskId = BigInt(`${Date.now()}${index}`);

  const price = (await fetch(`${BASE}/api/price`).then((response) => response.json())) as {
    usd?: number;
    cushion?: number;
    error?: string;
  };

  if (!price.usd || !price.cushion) {
    throw new Error(`could not load the live rate: ${price.error ?? 'unknown error'}`);
  }

  const quote = quoteBounty(demo.usd, price.usd, price.cushion);
  if (!quote) throw new Error('could not quote the bounty');

  const task = taskPda(creator.publicKey, taskId);
  const tx = new Transaction().add(
    createTaskInstruction({
      creator: creator.publicKey,
      taskId,
      requirementsHash: await sha256Bytes(requirementsMessage(description, criteria)),
      rewardLamports: quote.escrowLamports,
      usdCents: quote.usdCents,
      priceCents: quote.priceCents,
      cushionBps: quote.cushionBps,
      deadline,
    })
  );
  const signature = await sendAndConfirmTransaction(connection, tx, [creator], { commitment: 'confirmed' });

  const response = await fetch(`${BASE}/api/bounties`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({
      id: task.toBase58(),
      title,
      summary,
      description,
      category,
      acceptanceCriteria: criteria,
      deadline: new Date(Number(deadline) * 1000).toISOString(),
      rewardLamports: quote.escrowLamports.toString(),
      usdCents: quote.usdCents,
      priceCents: quote.priceCents,
      cushionBps: quote.cushionBps,
      txSignature: signature,
    }),
  });

  if (!response.ok) throw new Error(`create failed: ${response.status} ${await response.text()}`);

  console.log(
    `Seeded $${demo.usd} bounty at $${(price.usd / 1).toFixed(2)}/SOL (cushion ${(quote.cushionBps / 100).toFixed(0)}%):`
  );
  console.log(`  ${BASE}/bounties/${task.toBase58()}`);
}

main().catch((error) => {
  console.error('SEED FAILED:', error.message ?? error);
  process.exitCode = 1;
});
