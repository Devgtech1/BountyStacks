# BountyStacks hackathon demo — target length 2:30

**Important:** Record this only after the deployed devnet flow has been tested end-to-end. Keep a small `Devnet demo — test SOL has no real value` label visible. Do not use fabricated transaction confirmations.

| Time | Screen/action | Voiceover / on-screen text |
|---|---|---|
| 0:00–0:12 | Landing page; show “Good work deserves real pay”, the dollar reward examples and the theme toggle. | “BountyStacks is a bounty board where the reward is written in dollars, not in a moving crypto number.” |
| 0:12–0:35 | Open **Post**, type `$10`, show the live SOL rate, the volatility buffer and the escrow. Point at “Powered by Coingecko API”. | “A poster names a dollar amount. Coingecko quotes SOL/USD, we measure seven-day volatility, and the app locks that dollar value in SOL with a volatility buffer inside it.” |
| 0:35–0:55 | Connect Phantom, sign in, publish; show the **Funded on-chain** panel and the Explorer link. | “The escrow is funded by the Solana program in one approval. The bounty is open, and the worker can see exactly what is locked.” |
| 0:55–1:20 | Switch to a second wallet; open the bounty; submit a solution. | “Anyone can compete. Submission contents stay private: only the contributor and the creator can read them.” |
| 1:20–1:50 | Return to the creator wallet; open review; tick the criteria; show the full escrow payout and its live dollar value, then accept. | “One winner, paid in full. The program checks that the signer is the poster and that the winner actually submitted, then pays the whole escrow in one transaction.” |
| 1:50–2:10 | Show the confirmed payout and the completion receipt. | “The worker is paid the whole escrow, in one Solana transaction, with a public receipt.” |
| 2:10–2:25 | Open **Verify**; show the receipt: dollar reward, full escrow paid, quoted rate, Explorer link. | “Anyone can verify the promise, the payout, and the rate it was quoted at.” |
| 2:25–2:30 | Brand close. | “BountyStacks. Do a thing. Get paid.” |

## Recording checklist

- Use two funded devnet wallets (creator and contributor).
- Confirm wallet sign-in works for both wallets.
- Create a fresh bounty with a visible dollar amount and retain its ID and transaction signature.
- Submit from the contributor wallet; confirm another contributor cannot read that submission.
- Accept from the creator wallet; confirm the worker receives the full escrow and the payout transaction link is visible.
- Open Verify in a clean browser session and show the Dollar Lock receipt.
- Record the browser at 1080p, hide personal wallet details, keep the video under 180 seconds, and upload it to the hackathon submission form.

## Known-good data for this recording

The wallets live in `.devnet/` (gitignored — back them up before wiping the
machine). Never show a private key or a seed phrase on screen.

| Role | Public address | Devnet balance at last check |
| --- | --- | --- |
| Poster (your own wallet) | `7eFFztedY6BZpdvMfG981wUprBCG7RzZvxvbPXzpnqPk` | ~0.21 SOL |
| Contributor / worker | `fDU4KBfU3LSwnGTfTMsZXRp673J7E5RVPz1nQb9WEsf` | ~0.066 SOL |
| Seed wallet (already spent) | `FjbjXUcsnRmvuViqcQQPDkXeXjHrqMiPGGvosMkfisQf` | ~0.001 SOL |

A bounty costs roughly `dollars / 58` SOL plus network fees, so `$10` locks
about `0.17` SOL. Keep a small spare balance for the submission and the payout
approvals; `solana airdrop` is rate-limited, so request it well before you
record.

Already-completed settlement to show on the **Verify** screen (no wallet
needed):

- Bounty `Fspaq8t4Zgc9eaQZ1wg32auY2PZnhzJJDvtXH6i31zNK`
- Verify link: https://bountystacks.vercel.app/verify?bountyId=Fspaq8t4Zgc9eaQZ1wg32auY2PZnhzJJDvtXH6i31zNK
- It reads the $10 reward, the full escrow paid to one winner, the quoted rate and the payout transaction.

If you record a fresh poster→submitter→payout run first (recommended), swap the
bounty ID above for that new one so the video shows your own settlement.

If Phantom is not available in the recording browser, the whole story still
reads on screen: Explore (dollar cards), Post (live rate, buffer, escrow),
the completed bounty page, and the Verify receipt.
