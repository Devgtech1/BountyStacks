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
  devnet at `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH`, built as an
  **SBPF v3** ELF (Agave 4.5 refuses anything older).
- `scripts/e2e.ts` ran the whole money path on devnet against the deployed
  program: fund the escrow, submit, select one winner, pay the full escrow, and
  a verify receipt that read `verified: true`.
- The Anchor test suite passes against a local validator using the regenerated
  IDL, and the committed `target/idl/bountystacks.json` matches the program's
  current instructions.
- Browser transaction builders for `create_bounty`, `submit_solution`,
  `select_winner` and `refund` send real devnet transactions.
- Server-side verification of the on-chain bounty/submission/completion accounts
  before the database is updated.
- The marketplace checks that each escrow account is still owned by the deployed
  program, so rows left behind by an earlier deployment never appear as live
  bounties.
- Wallet sign-in (nonce challenge + signature) and session cookie handling.
- Administrator wallet allowlist, admin overview API and `/admin` panel.
- Expiry refunds are rejected on-chain once any submission exists.

## Dollar Lock (the Long Tail feature)

Implemented:

- `create_bounty(bounty_id, reward, deadline)` opens one escrow account and
  transfers exactly `reward` lamports into it. A future deadline and the minimum
  reward are enforced on-chain.
- `select_winner(winner_pubkey)` is poster-only, requires an open bounty and a
  recorded submission from the winner, pays the **full escrow**, writes a
  completion receipt and flips the status to `Completed`. It cannot run twice.
- `refund()` is poster-only, requires a passed deadline and zero submissions,
  and returns the escrow.
- `src/lib/pricing/sol.ts` reads SOL/USD spot and seven-day history from
  Coingecko, sizes the volatility buffer from realised volatility (6–20%), and
  exposes a clearly-labelled fallback.
- `src/lib/pricing/quote.ts` reproduces the escrow math on the client and
  server: dollars → lamports with integer arithmetic, plus the buffer slice.
- The create form takes a dollar amount, shows the live quote, buffer and escrow,
  sends the new instruction, and shows a **Funded on-chain** panel with the
  Solana Explorer link.
- The review screen shows the full escrow payout and its live dollar value; the
  accept API verifies the completion record, the winner, the creator and the
  exact full-escrow amount before updating the database.
- Bounty cards, bounty detail, profile, dashboards and the verify receipt show
  the dollar reward, the escrow link and the payout transaction.

Trust model and limits:

- The dollar quote is checked when the bounty is posted: the server re-derives
  the escrow from the stored quote and requires it to equal the on-chain reward,
  and rejects a quote more than 40% away from its own Coingecko price.
- After posting, the escrow is a fixed amount of SOL. A sharp fall can leave the
  winner's payout below the dollar target; the volatility buffer inside the
  escrow softens it. The next step is an on-chain price feed with a settlement
  instruction.
- The devnet legacy Pyth SOL/USD feed was stale when this was built, so it is
  not used.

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
