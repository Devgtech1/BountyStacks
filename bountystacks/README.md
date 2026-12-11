# BountyStacks

**Do a thing. Get paid.** BountyStacks is a Solana bounty board where the reward is written in **dollars**, not in a moving crypto number. A poster names a dollar amount and locks escrow; a worker does the job; the creator accepts one submission and the program pays the worker the dollars that were promised, refunding whatever cushion was not needed.

> **Status:** live on Solana **devnet** at https://bountystacks.vercel.app. Program `5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg`. It is **not audited**, targets devnet only, and must not be used with real-value SOL.

### On a phone

**Connect wallet** behaves like authorizing an app, not like moving into it. On Android the button goes straight to the wallet: the app opens on its own approval screen, the user approves, and the browser returns to the same tab - nothing is typed, no page is lost, and no wallet browser is opened. The first time, the browser asks once to allow this site to reach apps on this device; that grant is what lets the page talk to the wallet over loopback, and it is remembered. When a wallet is already present in the page (a wallet's own in-app browser), the normal picker is used and approval happens in place. Only a phone with no wallet adapter at all - iOS Safari, for one - falls back to a hand-off list (Phantom, Solflare), because there the wallet is reached by opening this page inside it; those links open in a **new tab** so this one survives. Below 760px the whole navigation is a four-tab bar - Home, Explore, Post, Profile - and each tab is its own page.

## What Dollar Lock does

Crypto prices move. A bounty posted as “1 SOL” can lose a third of its value before the work is delivered. Dollar Lock fixes that:

1. **The poster promises dollars.** They enter `$25`. The app quotes SOL/USD from Coingecko and derives the worker's SOL share from that exact quote.
2. **The escrow is sized from volatility.** The app measures seven-day SOL volatility, converts it to a cushion (clamped to 6–20%), and locks `worker share + cushion`.
3. **Settlement re-prices the promise.** When the creator accepts, the worker receives the dollar amount at the live rate, clamped between an on-chain floor and the escrow balance.
4. **The leftover cushion goes back.** The cushion is a deposit, not a fee. Unused cushion returns to the poster in the same transaction.

Everything that decides how many lamports move is integer arithmetic on the same numbers the program sees. No float ever decides a payout.

### The on-chain guarantee

`create_task` stores `usd_cents`, `price_cents` and `cushion_bps`, and **derives** `worker_lamports` from them on-chain. The poster must escrow at least `worker_lamports × (10000 + cushion_bps) / 10000`.

`accept_submission(payout_lamports)` requires:

```text
floor = worker_lamports × 10000 / (10000 + cushion_bps)
floor ≤ payout_lamports ≤ available escrow
```

It pays the winner, refunds `available − payout` to the creator, and writes a `CompletionRecord` containing the dollar amount, quoted rate, cushion, payout and refund. A poster cannot accept work and then drain the escrow with a one-lamport payout, and cannot pay more than is locked.

Because settlement is re-priced by the app (not by an on-chain oracle), the trust model is explicit: the program enforces the floor and ceiling, and the server independently re-prices at acceptance and rejects a payout more than 5% away from its own Coingecko quote. See “Known limitations”.

## Product rules

- Open competition: multiple contributors may submit; one winner receives the reward.
- Submission privacy: the contributor sees their own submission; the creator sees submissions for their own bounty; other users see only the count.
- Private submission content is stored off-chain. Only SHA-256 hashes and public transaction facts belong on-chain.
- The program prevents the creator from submitting to their own task and prevents accepting a task twice.
- The expiry-refund instruction rejects refunds if any on-chain submission exists. Such funds remain locked pending a reviewed dispute path.
- Minimum escrow is **0.05 SOL** as a spam guard; the advertised reward is always the dollar amount.

## Stack

- Next.js App Router, React, TypeScript and Tailwind CSS
- Solana wallet adapter (Phantom and Solflare registered explicitly; every Wallet Standard wallet is detected automatically)
- Anchor 0.31 / Rust program
- PostgreSQL + Prisma (Supabase in production)
- Wallet-message authentication (signed nonce; no password)
- AES-256-GCM encryption helper for private submission content
- Coingecko API for SOL/USD and volatility (server-side only)

## Repository layout

```text
src/app/                 Next.js pages and route handlers
src/components/          Shared navigation, wallet and bounty UI
src/lib/auth/            Signed-wallet session helpers
src/lib/crypto/          Private submission encryption helpers
src/lib/db/              Prisma client
src/lib/pricing/         Coingecko client, quote and settlement math
src/lib/solana/          RPC connection, PDAs, instruction builders
prisma/schema.prisma     PostgreSQL schema
programs/bountystacks/   Anchor program
docs/                    Architecture, security and demo notes
```

## Requirements

- Node.js 20 or newer and npm
- PostgreSQL database
- Rust toolchain, Solana CLI and Anchor 0.31.1 (use WSL2 on Windows)
- Any Solana wallet on Devnet (Phantom, Solflare, Backpack, Glow, or any Wallet Standard wallet)

## Local setup

1. Copy `.env.example` to `.env` and fill in the database URL, session secret, encryption key and `ADMIN_WALLET_ADDRESSES` (your public administrator wallet address).
2. Install packages: `npm install`.
3. Generate Prisma client: `npx prisma generate`.
4. Apply the database schema: `npx prisma db push`.
5. Start the website: `npm run dev`.
6. Visit `http://localhost:3000`.

If PostgreSQL runs inside WSL2, Windows may stop reaching it at `localhost:5432`
after WSL restarts (its port forwarding is not persistent). Either start the
server from WSL, or point `DATABASE_URL` at the WSL address instead:

```powershell
wsl -e bash -lc "ip -4 addr show eth0 | grep -o 'inet [0-9.]*'"
# then, in .env: postgresql://user:password@<that-ip>:5432/bountystacks?schema=public
```

The address changes when WSL restarts, so re-check it if the site reports
`database: unavailable`.

Generate secrets (PowerShell):

```powershell
# Session secret: use a long random value (at least 32 characters)
# Encryption key: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## Anchor program

The program is deployed and upgradeable on devnet:

| Item | Value |
| --- | --- |
| Program ID | `5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg` |
| ProgramData | `DtarwshXPZ8DGMNdBJ9LXgNmHCXLLjGUZTUJEypoWxDf` |
| Cluster | devnet |

Build and deploy:

```bash
anchor build          # host build, for `anchor test` against a local validator
anchor test
```

Devnet (Agave 4.5) only accepts **SBPF v3** programs, and the version is
carried in the ELF header's `e_flags` field as a plain number
(`0`=v0 … `4`=v4). Solana CLI 2.1.0 cannot produce it, so build with Solana
CLI **4.4.2** or newer:

```bash
cargo-build-sbf --arch v3 --sbf-out-dir target/deploy   # -> e_flags = 3
solana program deploy target/deploy/bountystacks.so \
  --program-id target/deploy/bountystacks-keypair.json \
  --upgrade-authority .devnet/creator.json --url devnet
```

Confirm the flag before deploying (offset 48, little-endian, must be `3`):

```bash
python3 -c "import struct,sys;print(struct.unpack_from('<I',open(sys.argv[1],'rb').read(),48)[0])" \
  target/deploy/bountystacks.so
```

`--arch v3` uses platform-tools v1.57 (Rust 1.95); `Cargo.lock` stays at lock
file `version = 3`. See `docs/DEPLOYMENT.md` for the toolchain details. Keep the
upgrade-authority keypair out of git.

### Running the program tests on Windows + WSL

The Anchor suite runs against a local validator. On a machine where the repo
lives on the Windows drive and WSL is the Linux side, three things bite:

- The validator's RocksDB ledger on a mounted Windows drive is slow to open, so
  `[test] startup_wait = 20000` is set in `Anchor.toml`.
- `ANCHOR_PROVIDER_URL` and `ANCHOR_WALLET` are not passed into Windows
  `node.exe` from WSL, so run the suite with a **Linux** Node
  (`npx ts-mocha -p ./programs/bountystacks/tsconfig.json -t 1000000 programs/bountystacks/tests/**/*.ts`)
  against a validator you started yourself with `--upgradeable-program`, and
  export both variables in that shell.
- `target/types/bountystacks.ts` is generated, not committed. Create it with
  `anchor idl type target/idl/bountystacks.json -o target/types/bountystacks.ts`
  after a build.

The full money path is also verified against deployed devnet by
`npx tsx scripts/e2e.ts`, which needs no local validator.

## Security

- Never commit `.env`, wallet keypairs, seed phrases or private keys.
- The public Solana ledger is not private. Never put submission URLs, notes, or contents in program accounts or transaction logs.
- A hash proves integrity, not confidentiality. Keep content off-chain and enforce access control server-side.
- Every write API verifies the corresponding on-chain transaction, signer and PDA before touching the database.
- Payouts are re-priced server-side at acceptance and rejected if they drift more than 5% from the server's own Coingecko quote.
- Every response carries a Content-Security-Policy that allows only self-hosted scripts and styles (plus the wallet modal's font), a `connect-src` limited to our own API, the devnet RPC, Coingecko and the wallet's own loopback socket (`ws://localhost:*`, the Mobile Wallet Adapter's local association), a `frame-src` limited to our own pages and Solflare's connector, `nosniff`, a strict referrer policy and a restrictive Permissions-Policy. `X-Powered-By` is off. See `next.config.ts`.
- The Solflare exception exists because its adapter has no extension-free alternative: without the browser extension it shows a full-screen `connect.solflare.com` iframe ("Get Extension / Use Web Wallet"). Denying that frame left Chrome's "content is blocked" page covering the app, which is what a user saw after picking Solflare on both a laptop and a phone. Only `solflare.com` and its subdomains may frame; the adapter is also given `network: Devnet` so the connector does not default to mainnet-beta.
- Framing is **not** blocked, and that is deliberate. `frame-ancestors 'none'` plus `X-Frame-Options: DENY` made the app unrenderable in wallet and in-app browsers, which is how most phones reach the site. `frame-ancestors *` is not a substitute either: a wildcard does not match an opaque origin. Every action that matters needs a wallet signature the user approves in their own wallet, which a frame cannot forge.
- Unexpected errors are mapped to a short user-facing message; raw infrastructure errors are logged, never returned.
- Have the program reviewed and tested before mainnet use. This repository targets Devnet only.

## Price data and Coingecko attribution

Live SOL/USD and the volatility-sized buffer come from the Coingecko API through `src/lib/pricing/sol.ts`.

- Requests run **server-side only**. `COINGECKO_API_KEY` travels as the `x-cg-demo-api-key` header, never in a URL, a client bundle or a log line, and `/api/price` returns numbers only.
- If the feed fails, the response says `source: "fallback"` and the UI labels the number as indicative. A fallback price is **never** attributed to Coingecko.
- Attribution follows the Coingecko API Terms (clause 4.3) and the attribution guide: the exact phrase **“Powered by Coingecko”**, at 11px, hyperlinked to `https://www.coingecko.com/en/api`, next to any live price display. It is implemented once in `src/components/coingecko/attribution.tsx`.
- We do not sell, rent or redistribute API access, and we do not use the Coingecko name or logo to suggest endorsement. The user-facing terms and privacy policy are at `/terms` and `/privacy`.
- Responses are cached server-side for 60 seconds (`revalidate = 60`); the 7-day chart is cached for 30 minutes. Both are well inside the 24-hour ceiling in the API Terms.
- The app uses the free Demo plan. If this project starts charging money, move to a paid plan that permits commercial use before launch.

## Known limitations

- **No on-chain price oracle.** Settlement uses a creator-signed payout bounded by the on-chain floor and escrow. The server re-prices and rejects drift, but a determined poster could still settle at the floor during a large SOL rally. A Pyth/Switchboard feed is the next step; the devnet legacy Pyth SOL/USD feed was stale when this was built.
- **No on-chain disputes.** A dispute opens an off-chain record that a person reviews. Escrow with existing submissions cannot be refunded through the expiry path.
- **No platform fee.** Posting and getting paid are free apart from the Solana network fee.
- **Devnet only, not audited.**

## Coingecko × Superteam Long Tail entry

BountyStacks is entered in the **Consumer Apps** track (build window 1–15 December 2026).

The new feature is **Dollar Lock**: a bounty is posted in dollars, the escrow is sized from live SOL/USD volatility, the worker is paid the dollar amount they agreed to, and any unused buffer returns to the poster.

- **Coingecko's role:** SOL/USD spot and seven-day history power the quote, the cushion and the settlement re-price. The product cannot function without that data.
- **Solana's role:** escrow, the dollar promise, the payout floor and the refund all settle in one devnet transaction, with a public completion receipt.
- **Why it fits the long tail:** small tasks in emerging markets are priced in local dollars, not in SOL. Dollar-denominated bounties make a $5–$50 job understandable to someone who has never held crypto.
