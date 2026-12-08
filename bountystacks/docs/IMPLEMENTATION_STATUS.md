# BountyStacks implementation status

This file distinguishes verified functionality from work that still requires
implementation or an independent review.

## Verified in this revision

- PostgreSQL/Prisma schema applied to a hosted Supabase PostgreSQL database and
  to a local PostgreSQL 16 instance.
- `npm ci`, `npm run lint`, `npm run typecheck` and `npm run build` pass.
- The GitHub Actions workflow builds the Anchor program and runs the escrow
  suite against a local validator on every push to `main`.
- The Anchor program compiles with the Solana SBF toolchain and is deployed to
  devnet at `5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg`, built as an
  **SBPF v3** ELF (Agave 4.5 refuses anything older).
- `scripts/e2e.ts` ran the whole money path on devnet against the deployed
  program: post with escrow, submit, accept, payout to the worker, cushion
  refund to the poster, and a verify receipt that read `verified: true`.
- The Anchor test suite passes against a local validator (10 passing) using the
  regenerated IDL, and the committed `target/idl/bountystacks.json` matches the
  program's current instructions.
- Browser transaction builders for `create_task`, `submit_solution`,
  `accept_submission` and `refund_expired_task` send real devnet transactions.
- Server-side verification of the on-chain task/submission/completion accounts
  before the database is updated.
- Wallet sign-in (nonce challenge + signature) and session cookie handling.
- Administrator wallet allowlist, admin overview API and `/admin` panel.
- Expiry refunds are rejected on-chain once any submission exists.

## Dollar Lock (the Long Tail feature)

Implemented:

- `create_task` takes `usd_cents`, `price_cents` and `cushion_bps`, derives
  `worker_lamports` on-chain and requires escrow to cover the worker share plus
  the cushion.
- `accept_submission(payout_lamports)` enforces
  `floor ≤ payout ≤ available`, pays the winner, refunds the remainder to the
  creator and writes a completion receipt with the quote, payout and refund.
- `src/lib/pricing/sol.ts` reads SOL/USD spot and seven-day history from
  Coingecko, sizes the cushion from realised volatility (6–20%), and exposes a
  clearly-labelled fallback.
- `src/lib/pricing/quote.ts` reproduces the program's integer quote math on the
  client and server.
- The create form takes a dollar amount, shows the live quote, cushion and total
  escrow, and sends the new instruction arguments.
- The review screen quotes the payout at the live rate, shows the cushion
  refund, and the accept API independently re-prices and rejects a payout more
  than 5% away from its own quote.
- Bounty cards, bounty detail, profile, dashboards and the verify receipt show
  the dollar reward and the Dollar Lock receipt.

Trust model and limits:

- Settlement is re-priced by the app, not by an on-chain oracle. The program
  guarantees the floor and the escrow ceiling; the server guards the live rate.
- The devnet legacy Pyth SOL/USD feed was stale when this was built, so it is
  not used. A production version should settle against a live oracle.
- Old task accounts created under the previous layout are not readable by the
  new client. The devnet marketplace was empty, so no real escrow was affected.

## Still required before a real-money or production launch

- Add and audit an on-chain dispute-resolution instruction. Admin dispute
  decisions currently record an outcome only; escrow remains locked and no
  funds move from the admin API.
- Add a live price oracle (Pyth or Switchboard) so settlement does not depend on
  a creator-signed quote.
- Implement platform-fee collection in the Anchor program. A database setting
  or frontend calculation is not sufficient to enforce fees.
- Implement a review window and a deterministic timeout/escalation path. Do not
  automatically pay an arbitrary submission when a creator becomes inactive.
- Add automated integration/security tests covering unauthorized access, bans,
  report handling, duplicate submissions, refunds with submissions, dispute
  outcomes and fee accounting.
- Obtain an independent smart-contract security review before mainnet use.

## Important limitations

- The platform targets Solana **devnet** only.
- Admin moderation prevents further application access but cannot confiscate or
  freeze SOL held in a PDA unless the on-chain program explicitly provides a
  secure, audited rule for that action.
- A database dispute decision is not an on-chain settlement.
- Platform revenue must be read from confirmed treasury transactions, not
  inferred from completed bounty volume.
- The program is not audited. Do not accept real-value SOL.
