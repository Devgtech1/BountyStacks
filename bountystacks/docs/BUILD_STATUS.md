# Build status

Last verified: 2026-12-12.

## What is verified working

- `npm ci` installs cleanly from the committed `package-lock.json`.
- `npx tsc --noEmit` passes.
- `npx eslint src scripts` passes.
- `npx prisma db push` applies the schema, including the Dollar Lock columns
  (`Bounty.usdCents`, `priceCents`, `cushionBps`, `workerLamports`;
  `Completion.refundedLamports`, `usdCents`, `priceCents`, `payoutPriceCents`,
  `cushionBps`).
- The site runs at **https://bountystacks.vercel.app**.
- The Anchor program builds an **SBPF v3** ELF with Solana CLI 4.4.2 /
  platform-tools v1.57 (Rust 1.86): `$HOME/bs-target-v3/deploy/bountystacks.so`,
  **234,520 bytes**, `e_flags = 3`.
- The Anchor suite passes against a local validator: **12 passing**, covering
  the full escrow lock, the full-escrow payout, a second payout attempt, a
  poster-only selection, a winner who never submitted, an empty bounty, an
  expiry refund, a refund before the deadline, a refund blocked by a
  submission, a refund from the wrong wallet, a reward below the minimum, a
  deadline in the past, and self-submission.
- That build is **deployed to devnet**: slot `532385313`, signature
  `5DxzTsJ7UF6Jr3jsQ8Zg7XX2KonZAzszEVQWry7Dt9afBsY9ayzuNoYaxNQ9pJTxNhrYhwr2JTMHXJjxpcXNyvsv`.
  The on-chain program data was re-read from the RPC and confirms
  `e_flags = 3` inside the account.
- Program ID: `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`
  - program data account `5SZ2r6XjEcPmtPY7KS4GR9jHrk4L4T5zqTkYbUutBVuC`
  - upgrade authority `fDU4KBfU3LSwnGTfTMsZXRp673J7E5RVPz1nQb9WEsf`

## Toolchain used

- Node.js 20+, Next.js 15.5.x, Prisma 6.19.x
- Solana CLI **4.4.2** (build + deploy), Anchor CLI 0.31.1 (tests + IDL)
- **Program build: `cargo-build-sbf --arch v3` (platform-tools v1.57, Rust
  1.86), which emits SBPF v3.** Devnet runs Agave 4.5 and refuses anything
  older with `Detected sbpf_version required by the executable which are not
  enabled`.
- The SBPF version lives in the ELF header's `e_flags` field as a plain number
  (`0`=v0 … `4`=v4); anything else is `SBPF reserved`. Solana CLI 2.1.0 cannot
  express v3 — its `--arch sbfv1|sbfv2` writes a legacy `0x20` bit flag that
  both the cluster and its own deploy client reject, which is why the older
  toolchain is no longer used.

## Still outstanding

- Re-run the GitHub Actions workflow (`.github/workflows/anchor.yml`); the
  suite is now twelve tests.
- Point a custom domain at the Vercel project (optional).
- Independent security review before any mainnet or real-value use.
- Dispute resolution and platform fees are not implemented on-chain.
