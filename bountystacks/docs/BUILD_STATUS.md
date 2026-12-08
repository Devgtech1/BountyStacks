# Build status

Last verified: 2026-12-07.

## What is verified working

- `npm ci` installs cleanly from the committed `package-lock.json`
  (regenerated with npm 10 so the optional `utf-8-validate` peers resolve the
  same way on CI as locally).
- `npx tsc --noEmit` passes.
- `npx eslint src scripts` passes.
- `npx prisma db push` applies the schema, including the Dollar Lock columns
  (`Bounty.usdCents`, `priceCents`, `cushionBps`, `workerLamports`;
  `Completion.refundedLamports`, `usdCents`, `priceCents`, `payoutPriceCents`,
  `cushionBps`).
- The site runs at **https://bountystacks.vercel.app**.
- The live site (commit `7d368ef`) passed the same end-to-end flow against the
  hosted Supabase database: bounty
  `39TE2FCWVfopPc8cNwDH6wgpr4oKYKD2RtUGSiJgtf1E`, worker payout `169,434,090`
  lamports, and a verify receipt that read `verified: true`.
- The Anchor program builds an **SBPF v3** ELF with Solana CLI 4.4.2 /
  platform-tools v1.57 (Rust 1.95): `$HOME/bs-target-v3/deploy/bountystacks.so`,
  **237,208 bytes**, `e_flags = 3`.
- The Anchor suite passes against a local validator: **10 passing**, covering
  the quoted-dollar payout plus cushion refund, a payout below the floor, a
  payout above escrow, escrow below the quote, a reward below the on-chain
  minimum, a zero SOL price, self-submission, an expiry refund, a refund
  blocked by a submission, and a refund signed by the wrong wallet.
- That build is **deployed to devnet**: slot `530630979`, signature
  `2mBf5q8cn9A8yQYnWiw3XhzFN4ZzJG4tag8biBE9Y23Yht4UEpQHfKwEEYHkFBLJmmUqZNGXCD7u2HvHYmeyqtKg`.
  The on-chain program data was re-read from the RPC and confirms
  `e_flags = 3` inside the account.
- Program ID: `5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg`
  - program data account `DtarwshXPZ8DGMNdBJ9LXgNmHCXLLjGUZTUJEypoWxDf`
  - upgrade authority `fDU4KBfU3LSwnGTfTMsZXRp673J7E5RVPz1nQb9WEsf`

## Toolchain used

- Node.js 20+, Next.js 15.5.x, Prisma 6.19.x
- Solana CLI **4.4.2** (build + deploy), Anchor CLI 0.31.1 (tests only)
- **Program build: `cargo-build-sbf --arch v3` (platform-tools v1.57, Rust
  1.95), which emits SBPF v3.** Devnet runs Agave 4.5 and refuses anything
  older with `Detected sbpf_version required by the executable which are not
  enabled`.
- The SBPF version lives in the ELF header's `e_flags` field as a plain number
  (`0`=v0 … `4`=v4); anything else is `SBPF reserved`. Solana CLI 2.1.0 cannot
  express v3 — its `--arch sbfv1|sbfv2` writes a legacy `0x20` bit flag that
  both the cluster and its own deploy client reject, which is why the older
  toolchain is no longer used.
- `Cargo.lock` still carries a Rust 1.75-compatible set from the v1.42 era
  (`borsh 1.5.7`, `solana-program 2.0.25`, `thiserror 1.0.69`,
  `zeroize_derive 1.4.2`, `anchor-lang 0.31.1`) at lock file `version = 3`.
  The v1.57 toolchain builds it unchanged, so the pins are harmless; leave them
  alone unless a dependency bump is deliberately re-tested.

## Still outstanding

- Re-run the GitHub Actions workflow (`.github/workflows/anchor.yml`) after the
  Dollar Lock rewrite. The suite is now ten tests; it last ran green with six.
- Point a custom domain at the Vercel project (optional).
- Independent security review before any mainnet or real-value use.
- Dispute resolution and platform fees are not implemented on-chain.
