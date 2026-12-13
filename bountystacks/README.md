# BountyStacks

**Do a thing. Get paid.** BountyStacks is a Solana bounty board where the reward is written in **dollars**, not in a moving crypto number. A poster names a dollar amount, the app quotes SOL at the live Coingecko rate and locks that escrow on-chain, a worker does the job, and the poster pays one winner the entire escrow in a single transaction.

> **Status:** live on Solana **devnet** at https://bountystacks.vercel.app. Program `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`. It is **not audited**, targets devnet only, and must not be used with real-value SOL.

### On a phone

**Connect wallet** behaves like authorizing an app, not like moving into it. On Android the button goes straight to the wallet: the app opens on its own approval screen, the user approves, and the browser returns to the same tab - nothing is typed, no page is lost, and no wallet browser is opened. The first time, the browser asks once to allow this site to reach apps on this device; that grant is what lets the page talk to the wallet over loopback, and it is remembered. When a wallet is already present in the page (a wallet's own in-app browser), the normal picker is used and approval happens in place. Only a phone with no wallet adapter at all - iOS Safari, for one - falls back to a hand-off list (Phantom, Solflare), because there the wallet is reached by opening this page inside it; those links open in a **new tab** so this one survives. Below 760px the whole navigation is a four-tab bar - Home, Explore, Post, Profile - and each tab is its own page.

## Screenshots

| | |
| --- | --- |
| ![Landing page](docs/screenshots/landing.jpg) | ![Phone home and explore](docs/screenshots/mobile.jpg) |
| The landing page: the pitch, a live funded bounty and **Powered by Coingecko** next to every dollar figure. | The phone layout below 760px: four tabs (Home, Explore, Post, Profile) and a dollar price on every card. |
| ![Bounty page](docs/screenshots/bounty.jpg) | ![Verify receipt](docs/screenshots/verify.jpg) |
| A funded devnet bounty: the dollar reward, the locked SOL, the price buffer and the escrow account on Solana Explorer. | The public receipt of a completed bounty: $10 promised, the full escrow paid to one winner, the quoted rate and the settlement transaction. |

## What Dollar Lock does

Crypto prices move. A bounty posted as “1 SOL” can lose a third of its value before the work is delivered. Dollar Lock fixes that:

1. **The poster promises dollars.** They enter `$25`. The app quotes SOL/USD from Coingecko and converts the dollars into the exact lamport escrow.
2. **The escrow is sized from volatility.** The app measures seven-day SOL volatility and marks a slice of the escrow (clamped to 6–20%) as the price buffer. That slice is what keeps the payout near the dollar target if SOL falls before the work is paid.
3. **The winner is paid in full.** The poster picks one submission; the program pays that wallet the whole escrow in one transaction. Nothing is split and nothing stays locked.
4. **Unclaimed escrow goes back.** If the deadline passes and nobody submitted, the poster reclaims the full escrow.

Everything that decides how many lamports move is integer arithmetic on the same numbers the program sees. No float ever decides a payout. The winner receives the full escrow, so the price buffer is part of the reward rather than a fee.

### The on-chain guarantee

The program is deliberately small. Four instructions, one escrow account per bounty, one completion record:

| Instruction | What it enforces |
| --- | --- |
| `create_bounty(bounty_id, reward, deadline)` | Future deadline, minimum reward, and a transfer of exactly `reward` lamports into the bounty's PDA. |
| `submit_solution(solution_hash)` | Only while open and before the deadline; the poster cannot submit to their own bounty; increments the on-chain submission count. |
| `select_winner(winner_pubkey)` | Only the poster signs, only while open, only for a wallet with a recorded submission, and never the poster. Pays the **entire** escrow, writes a `CompletionRecord`, and flips the status to `Completed`, so the same escrow cannot be released twice. |
| `refund()` | Only the poster signs, only after the deadline, and only while the bounty is open with zero submissions. Returns the escrow. |

The dollar reward, the SOL quote and the volatility buffer are stored off-chain because the program must not trust them for custody. They are checked when the bounty is posted: the API re-derives the escrow from `usdCents`, `priceCents` and `cushionBps`, requires it to equal the on-chain `reward` lamports exactly, and rejects a quote more than 40% away from the server's own Coingecko price. The bounty page shows the dollar reward and links to the escrow account so anyone can compare the listing with the chain.

## Product rules

- Open competition: multiple contributors may submit; one winner receives the full escrow.
- Submission privacy: the contributor sees their own submission; the creator sees submissions for their own bounty; other users see only the count.
- Private submission content is stored off-chain. Only SHA-256 hashes and public transaction facts belong on-chain.
- The program prevents the creator from submitting to their own bounty, prevents selecting a winner who never submitted, and prevents paying the same bounty twice.
- The refund instruction rejects refunds if any on-chain submission exists. Such funds remain locked pending a reviewed dispute path.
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

## How Solana is used

Solana is not a wallet badge on top of a web form: it is where the money lives.

- **An Anchor program holds the escrow.** Four instructions (`create_bounty`, `submit_solution`, `select_winner`, `refund`) own one PDA escrow account per bounty. A poster's reward leaves their wallet and sits in that account until the program releases it - the app cannot move it, because the program only pays the recorded creator, the recorded winner, or the creator after an empty deadline.
- **One winner is paid in full.** `select_winner` pays the entire escrow balance (less the account's rent reserve) in a single devnet transaction, writes a `CompletionRecord` PDA and flips the bounty to `Completed`, so the same escrow cannot be released twice.
- **Devnet only.** Program `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`; every transaction the UI sends is an ordinary wallet approval, one per action.
- **Public receipts.** `/verify` reads the on-chain completion record and the settlement transaction, so a completed payout is checkable without trusting the site.

The program source, the test suite and the deployment record are described in **Anchor program** below.

## Anchor program

The program is deployed and upgradeable on devnet:

| Item | Value |
| --- | --- |
| Program ID | `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH` |
| ProgramData | `5SZ2r6XjEcPmtPY7KS4GR9jHrk4L4T5zqTkYbUutBVuC` |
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
- At posting time the API re-derives the escrow from the dollar quote and requires it to equal the on-chain reward; a quote more than 40% away from the live Coingecko price is rejected.
- Every response carries a Content-Security-Policy that allows only self-hosted scripts and styles (plus the wallet modal's font), a `connect-src` limited to our own API, the devnet RPC, Coingecko and the wallet's own loopback socket (`ws://localhost:*`, the Mobile Wallet Adapter's local association), a `frame-src` limited to our own pages and Solflare's connector, `nosniff`, a strict referrer policy and a restrictive Permissions-Policy. `X-Powered-By` is off. See `next.config.ts`.
- The Solflare exception exists because its adapter has no extension-free alternative: without the browser extension it shows a full-screen `connect.solflare.com` iframe ("Get Extension / Use Web Wallet"). Denying that frame left Chrome's "content is blocked" page covering the app, which is what a user saw after picking Solflare on both a laptop and a phone. Only `solflare.com` and its subdomains may frame; the adapter is also given `network: Devnet` so the connector does not default to mainnet-beta.
- Framing is **not** blocked, and that is deliberate. `frame-ancestors 'none'` plus `X-Frame-Options: DENY` made the app unrenderable in wallet and in-app browsers, which is how most phones reach the site. `frame-ancestors *` is not a substitute either: a wildcard does not match an opaque origin. Every action that matters needs a wallet signature the user approves in their own wallet, which a frame cannot forge.
- Unexpected errors are mapped to a short user-facing message; raw infrastructure errors are logged, never returned.
- Have the program reviewed and tested before mainnet use. This repository targets Devnet only.

## How the Coingecko API is used (and attributed)

Live SOL/USD and the volatility-sized buffer come from the Coingecko API through `src/lib/pricing/sol.ts`:

- `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` supplies the spot rate behind every dollar figure: the quote a poster sees, the escrow the API re-derives, and the dollars shown on a bounty, a card and a receipt. Cached 60 seconds.
- `GET /coins/solana/market_chart?vs_currency=usd&days=7` supplies the 7-day history used to measure volatility and size the price buffer that sits inside the escrow. Cached 30 minutes.
- The product cannot function without this data. Remove the feed and there is no dollar quote, no buffer and no escrow amount to lock; the app would fall back to a labelled indicative rate with no Coingecko attribution.
- Requests run **server-side only**. `COINGECKO_API_KEY` travels as the `x-cg-demo-api-key` header, never in a URL, a client bundle or a log line, and `/api/price` returns numbers only.
- If the feed fails, the response says `source: "fallback"` and the UI labels the number as indicative. A fallback price is **never** attributed to Coingecko.
- Attribution follows the Coingecko API Terms (clause 4.3) and the attribution guide's exact wording, **“Powered by Coingecko API”**, at 11px, hyperlinked to `https://www.coingecko.com/en/api/`, next to any live price display. It is implemented once in `src/components/coingecko/attribution.tsx`.
- We do not sell, rent or redistribute API access, and we do not use the Coingecko name or logo to suggest endorsement. The user-facing terms and privacy policy are at `/terms` and `/privacy`.
- Responses are cached server-side for 60 seconds (`revalidate = 60`); the 7-day chart is cached for 30 minutes. Both are well inside the 24-hour ceiling in the API Terms.
- The app uses the free Demo plan. If this project starts charging money, move to a paid plan that permits commercial use before launch.

## Known limitations

- **No on-chain price oracle.** The dollar quote is checked when the bounty is posted; after that the escrow is a fixed amount of SOL. If SOL falls sharply before payout, the winner's escrow is worth less than the dollar target (the volatility buffer inside the escrow softens the drop). A Pyth/Switchboard feed is the next step; the devnet legacy Pyth SOL/USD feed was stale when this was built.
- **No on-chain disputes.** A dispute opens an off-chain record that a person reviews. Escrow with existing submissions cannot be refunded through the expiry path.
- **No platform fee.** Posting and getting paid are free apart from the Solana network fee.
- **Devnet only, not audited.**

## Coingecko × Superteam Long Tail entry

BountyStacks is entered in the **Consumer Apps** track (build window 1–15 December 2026).

### What was built from 1 December 2026

The repository existed before the hackathon, so only the following is new work, started on 1 December and shipped inside the window. Everything else is the earlier bounty board it builds on.

- **Dollar Lock as a product concept:** the reward is a dollar amount; the app quotes SOL/USD, sizes the escrow from seven-day volatility and puts the price buffer inside the escrow rather than on top of it. Before 1 December the board priced rewards in SOL.
- **A new Anchor program:** four instructions (`create_bounty`, `submit_solution`, `select_winner`, `refund`), one escrow PDA and one completion record per bounty, full-escrow payout, no double release, poster-only selection, refund only after an empty deadline. Deployed to devnet at `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`; a 12-case Anchor suite runs in CI.
- **The Coingecko pricing layer:** `src/lib/pricing/` (spot quote, seven-day history, volatility clamp, quote/escrow math), `GET /api/price`, server-side caching, key handling, and the attribution component.
- **The public receipt:** `select_winner` writes a `CompletionRecord`; `/verify` reads it back from the chain, and `/api/verify/[bountyId]` serves the same facts as JSON.
- **The consumer experience:** the landing page, Explore cards priced in dollars, the Post flow with a live quote and "Funded on-chain" confirmation, the review and payout screens, the four-tab phone layout, and the one-tap mobile wallet connection.
- **Verification on the write path:** the posting API re-derives the escrow from the stored quote and rejects a quote more than 40% off the live rate; the accept API verifies the settlement transaction before recording a completion.

The new feature is **Dollar Lock**: a bounty is posted in dollars, the escrow is converted at the live SOL/USD rate with a volatility buffer inside it, one winner is paid the full escrow, and the public completion record shows the dollar reward and the payout together.

- **Coingecko's role:** SOL/USD spot and seven-day history power the quote, the volatility buffer and every dollar figure in the product. The product cannot function without that data.
- **Solana's role:** escrow, the one-winner payout and the refund all settle in one devnet transaction, with a public completion receipt.
- **Why it fits the long tail:** small tasks in emerging markets are priced in local dollars, not in SOL. Dollar-denominated bounties make a $5–$50 job understandable to someone who has never held crypto.
