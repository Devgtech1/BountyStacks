# BountyStacks — Dollar Lock

**Do a thing. Get paid.** A Solana bounty board where the reward is written in **dollars**, not in a moving crypto number. A poster names a dollar amount, the app quotes SOL at the live Coingecko rate, locks that escrow on-chain with a volatility buffer inside it, a worker does the job, and the poster pays one winner the **entire escrow** in a single transaction.

- **Live app (devnet):** https://bountystacks.vercel.app
- **Program:** [`AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`](https://explorer.solana.com/address/AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH?cluster=devnet)
- **A real settlement, checkable without an account:** https://bountystacks.vercel.app/verify?bountyId=Fspaq8t4Zgc9eaQZ1wg32auY2PZnhzJJDvtXH6i31zNK
- **Full documentation:** [bountystacks/README.md](bountystacks/README.md)

> Devnet only, test SOL, no real value, **not audited**. Do not send mainnet funds.

![The landing page](bountystacks/docs/screenshots/landing.jpg)

## The problem

Freelance work in crypto is priced in the loudest currency. A bounty posted as “1 SOL” can lose a third of its value between the post and the payout. Workers stop trusting the number; posters over-collateralise to compensate.

## What Dollar Lock does

1. The poster types a dollar amount, say `$10`.
2. Coingecko quotes SOL/USD; the app measures SOL's last seven days of volatility and sizes a buffer (clamped to 6–20%) **inside** the escrow.
3. One wallet approval locks the whole amount in a program-owned escrow account. The page then says **Funded on-chain** and links the account on Solana Explorer.
4. The poster picks one submission. The program pays that wallet the full escrow in one transaction and writes a `CompletionRecord`.
5. If nobody submitted by the deadline, the poster reclaims the escrow with a second approval.

Nothing that decides how many lamports move is floating point, and the dollar quote is never trusted for custody: the API re-derives the escrow from the stored quote and rejects a quote more than 40% away from the live Coingecko rate.

## How the Coingecko API is used

The product cannot function without it.

- `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` — the spot rate behind every dollar figure: the quote a poster sees, the escrow the server re-derives, and the dollars shown on a card, a bounty and a receipt.
- `GET /coins/solana/market_chart?vs_currency=usd&days=7` — the daily closes used to measure volatility and size the price buffer.
- Server-side only: the key travels as a header (`x-cg-demo-api-key`), never in a URL or a client bundle; `/api/price` returns numbers only.
- Attribution uses the guide's exact wording, **“Powered by Coingecko API”**, at 11px, linked to https://www.coingecko.com/en/api/, wherever live price data appears. A fallback rate is labelled indicative and is **never** attributed to Coingecko.

## How Solana is used

- An Anchor program owns the money: `create_bounty(bounty_id, reward, deadline)`, `submit_solution(solution_hash)`, `select_winner(winner_pubkey)`, `refund()`.
- One escrow PDA per bounty. `select_winner` pays the whole balance minus the rent reserve, writes a `CompletionRecord` PDA and flips the status to `Completed`, so the same escrow cannot be released twice.
- Only the poster can select a winner, only a wallet that actually submitted can win, and the poster cannot submit to their own bounty.
- Every action is one ordinary wallet approval. `/verify` reads the completion record and the settlement transaction straight from devnet.

## What was built from 1 December 2026

The repository existed before the hackathon. The new work is Dollar Lock:

- the dollar-first product model and the volatility buffer inside the escrow;
- a new four-instruction Anchor program (devnet), with a 12-case suite running in CI;
- the Coingecko pricing layer (`src/lib/pricing/`), `/api/price`, caching, key handling and attribution;
- the public receipt (`/verify`, `/api/verify/[bountyId]`);
- the consumer experience: landing page, dollar-priced Explore cards, Post with a live quote and funding confirmation, review/payout screens, four-tab phone layout, one-tap mobile wallet connect;
- write-path verification of the on-chain escrow, signer and settlement transaction.

More detail, including the file-by-file account, is in **[bountystacks/README.md → What was built from 1 December 2026](bountystacks/README.md#what-was-built-from-1-december-2026)**.

## Screenshots

| Phone layout | A funded bounty |
| --- | --- |
| ![Phone home and explore](bountystacks/docs/screenshots/mobile.jpg) | ![Bounty page](bountystacks/docs/screenshots/bounty.jpg) |

| | |
| --- | --- |
| ![Verify receipt](bountystacks/docs/screenshots/verify.jpg) | A public receipt: $10 promised, the full escrow paid to one winner, the quoted rate and the settlement transaction. |

## Run it

```bash
cd bountystacks
cp .env.example .env        # fill DATABASE_URL, SESSION_SECRET, SUBMISSION_ENCRYPTION_KEY
npm install
npx prisma generate
npx prisma db push
npm run dev                 # http://localhost:3000
```

The Anchor program, the devnet build (`cargo-build-sbf --arch v3`), the test suite and the end-to-end script are documented in **[bountystacks/README.md](bountystacks/README.md)**.

## Stack

Next.js App Router · TypeScript · Tailwind · PostgreSQL + Prisma (Supabase in production) · Anchor 0.31 / Rust · Solana wallet adapter · Coingecko API (server-side).
