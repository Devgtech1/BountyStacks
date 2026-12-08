# Long Tail submission copy

Paste these blocks into the Superteam Earn submission form.

## Track

**Consumer Apps** (only).

## Name

BountyStacks · Dollar Lock

## One-liner (fits the short field)

A bounty board where the reward is written in dollars and protected against SOL's swings, so “do a thing, get paid” actually means it.

## Links

| What | Where |
| --- | --- |
| Live app | https://bountystacks.vercel.app |
| Source | https://github.com/Devgtech1/BountyStacks |
| Program (devnet) | https://explorer.solana.com/address/5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg?cluster=devnet |
| Demo video | _add the recorded link before submitting_ |

## Full description

**The problem.** Freelance work in crypto is priced in the loudest currency. A bounty posted as “1 SOL” can lose a third of its value between the post and the payout. Workers notice, and they stop trusting the number. Posters notice too, and they over-collateralise just in case.

**What we built.** BountyStacks is a bounty board where the poster names a **dollar amount**. Dollar Lock turns that promise into a real escrow:

1. The poster types `$25`. Coingecko quotes SOL/USD and the app measures SOL's last seven days of volatility.
2. The program derives the worker's SOL share from that quote and requires escrow of `worker share + cushion`, where the cushion is scaled to the measured volatility (clamped to 6–20%).
3. On acceptance the promise is re-priced at the live rate, clamped between an on-chain floor and the escrow balance. The worker gets the dollars; the unused cushion returns to the poster in the same transaction.
4. A `CompletionRecord` stores the promised dollars, the quoted rate, the amount paid, the refund and the cushion, so anyone can check the receipt.

The program never trusts a floating-point number: `create_task` derives `worker_lamports` on-chain from `usd_cents`, `price_cents` and `cushion_bps`, and `accept_submission(payout_lamports)` rejects anything below the floor or above the escrow.

**Why Coingecko is core.** Every dollar figure in the product comes from the Coingecko API, server-side only:

- `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` for the quote shown on the home page, Explore, the create form and the settlement screen;
- `/coins/solana/market_chart?vs_currency=usd&days=7` for the daily closes used to size the cushion;
- the same two endpoints power the server-side sanity checks that reject a poster's quote more than 40% away from the live rate, and a payout more than 5% away from the server's own re-quote.

The exact required attribution, **“Powered by Coingecko”**, is rendered wherever price data appears and links to https://www.coingecko.com/en/api. The key is sent as a header, never in a URL, and never reaches the browser. If Coingecko is unreachable the UI says so plainly and never attaches the attribution to the fallback number.

**Built for this hackathon (from 1 December).** Dollar Lock (program, quote math, cushion model), the dollar-first UI, the settle-and-refund flow, the public receipt, Coingecko integration and compliance, wallet sign-in, private submissions, and the mobile tab navigation with Explore, Post and Profile as real pages.

**Try it in two minutes.** Open the app, browse the three funded demo bounties, open one and read the Dollar Lock line, then open **Verify** and paste the completed bounty ID `39TE2FCWVfopPc8cNwDH6wgpr4oKYKD2RtUGSiJgtf1E` to see a real devnet settlement: $10 promised, paid at the quoted rate, cushion returned.

**Honest limits.** Devnet only, test SOL, no real value, not audited. Settlement is re-priced by the app rather than an on-chain oracle (the devnet legacy Pyth feed was stale); the program enforces the floor and ceiling, the server enforces the live-rate band. Disputes are recorded but cannot move escrow yet. Details in `docs/IMPLEMENTATION_STATUS.md`.

## Checklist before hitting submit

- [ ] Demo video recorded (script: `docs/DEMO_SCRIPT.md`) and link pasted above.
- [ ] `COINGECKO_API_KEY` added to Vercel Production (optional; the public tier works).
- [ ] The three demo bounties are still open: https://bountystacks.vercel.app/bounties
- [ ] The Verify receipt above loads.
