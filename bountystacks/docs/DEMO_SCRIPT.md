# BountyStacks hackathon demo — target length 2:30

**Important:** Record this only after the deployed devnet flow has been tested end-to-end. Keep a small `Devnet demo — test SOL has no real value` label visible. Do not use fabricated transaction confirmations.

| Time | Screen/action | Voiceover / on-screen text |
|---|---|---|
| 0:00–0:12 | Landing page; show “Good work deserves real pay”, the dollar reward examples and the theme toggle. | “BountyStacks is a bounty board where the reward is written in dollars, not in a moving crypto number.” |
| 0:12–0:35 | Open **Post**, type `$25`, show the live SOL rate, the volatility cushion and the total escrow. Point at “Powered by Coingecko”. | “A poster names a dollar amount. Coingecko quotes SOL/USD, we measure seven-day volatility, and the app locks the worker's share plus a cushion.” |
| 0:35–0:55 | Connect Phantom, sign in, publish; show the confirmed transaction and the new listing with the dollar reward. | “The escrow is funded by the Solana program. The bounty is open, and the worker can see exactly what they will be paid.” |
| 0:55–1:20 | Switch to a second wallet; open the bounty; submit a solution. | “Anyone can compete. Submission contents stay private: only the contributor and the creator can read them.” |
| 1:20–1:50 | Return to the creator wallet; open review; tick the criteria; show the live settlement quote (worker receives, cushion back) and accept. | “At acceptance the promise is re-priced at the live rate. The program refuses a payout below the cushion floor, and the unused cushion returns to the poster.” |
| 1:50–2:10 | Show the confirmed payout and the completion receipt. | “The worker is paid the dollars they agreed to, in one Solana transaction, with a public receipt.” |
| 2:10–2:25 | Open **Verify**; show the Dollar Lock receipt: promised, paid, cushion back, quoted vs settled rate, Explorer link. | “Anyone can verify the promise, the payout, the refund and the rate that settled it.” |
| 2:25–2:30 | Brand close. | “BountyStacks. Do a thing. Get paid.” |

## Recording checklist

- Use two funded devnet wallets (creator and contributor).
- Confirm wallet sign-in works for both wallets.
- Create a fresh bounty with a visible dollar amount and retain its ID and transaction signature.
- Submit from the contributor wallet; confirm another contributor cannot read that submission.
- Accept from the creator wallet; confirm the worker receives the dollar amount at the live rate and the cushion refund is visible.
- Open Verify in a clean browser session and show the Dollar Lock receipt.
- Record the browser at 1080p, hide personal wallet details, keep the video under 180 seconds, and upload it to the hackathon submission form.

## Known-good data for this recording

The wallets live in `.devnet/` (gitignored — back them up before wiping the
machine). Never show a private key or a seed phrase on screen.

| Role | Public address | Devnet balance at last check |
| --- | --- | --- |
| Creator / poster | `fDU4KBfU3LSwnGTfTMsZXRp673J7E5RVPz1nQb9WEsf` | ~1.21 SOL |
| Contributor / worker | `FjbjXUcsnRmvuViqcQQPDkXeXjHrqMiPGGvosMkfisQf` | ~0.55 SOL |

A bounty costs roughly `dollars / 59 * 1.2` SOL plus network fees, so `$25`
locks about `0.51` SOL. Keep a spare devnet wallet funded as a second
contributor; `solana airdrop` is rate-limited, so request it well before you
record.

Already-completed settlement to show on the **Verify** screen (no wallet
needed):

- Bounty `39TE2FCWVfopPc8cNwDH6wgpr4oKYKD2RtUGSiJgtf1E`
- Verify link: https://bountystacks.vercel.app/verify?bountyId=39TE2FCWVfopPc8cNwDH6wgpr4oKYKD2RtUGSiJgtf1E
- It reads: promised `$10`, paid `0.169 SOL`, cushion returned `0.034 SOL`, covered to `−20%`.

If Phantom is not available in the recording browser, the whole story still
reads on screen: Explore (dollar cards), Post (live rate, cushion, escrow),
the completed bounty page, and the Verify receipt.
