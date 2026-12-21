# BountyStacks hackathon demo - delivered cut, 2:06

The video is generated, not hand-edited: the capture scripts record the real app
with Playwright, `npm run demo:voice` narrates it, and `npm run demo:build` sizes
every shot to its narration and mixes the bed. Output: `docs/demo/demo-video.mp4`.

| Time | Screen/action | Voiceover |
|---|---|---|
| 0:00 | Title card | "A bounty paid in crypto can lose a third of its value before the work is even paid for. BountyStacks fixes that by pricing the reward in dollars." |
| 0:10 | Landing: hero, $500 example, dollar-lock cards | "Post a bounty in dollars. Coingecko prices one Solana coin right now, and that quote decides exactly how much is locked on chain. A buffer inside the escrow keeps the payout steady if the price dips." |
| 0:29 | Theme toggle: light to dark and back | "It ships light and dark. The dollar lock reads the same in both: the live rate, the buffer and the full escrow, all before you connect a wallet." |
| 0:42 | Explore: three funded bounties, search and filters | "Every bounty here is already funded. Three are open right now, and you can search the board or filter it by category." |
| 0:51 | $15 bounty: criteria, Dollar Lock line, rules | "This one is real: fifteen dollars, locked on devnet at the rate quoted when it was posted. One winner takes the whole escrow, submissions stay private, and an empty deadline refunds the poster." |
| 1:05 | Phone: real tab navigation at 430px, 2x | "The same app on a phone, with Home, Explore, Post and Profile as real tabs. The dollar price, the live rate and the full escrow are all visible before you connect a wallet." |
| 1:20 | Post page: typing the brief and criteria | "Writing the brief is the whole spec: what you want, and the criteria you will judge it by. The quote updates as you set the reward, and the buffer is shown before anything is signed." |
| 1:38 | Post page: $10 reward, live rate, buffer, full escrow | "Name a dollar amount. The quote updates live, and the buffer and the full escrow are shown before you sign. One approval funds it on chain." |
| 1:49 | Verify: receipt of the real devnet settlement | "A Solana program holds the escrow, not us. When the work is accepted, one instruction releases the entire escrow to the winner and writes a receipt anyone can check on chain." |
| 2:02 | Outro: URL, devnet disclaimer, attribution | "BountyStacks. Do a thing. Get paid." |

The two wallet approvals are the only beats not in the cut: they need the phone's
owner to tap the wallet popup. Record Connect -> Publish -> Accept, save it as
`docs/demo/raw/approval.mp4`, then
sizes every shot to its narration and mixes the bed. Output:
`docs/demo/demo-video.mp4`.

| Time | Screen/action | Voiceover |
|---|---|---|
| 0:00 | Title card: "Do a thing. Get paid." | "A bounty paid in crypto can lose a third of its value before the work is even paid for. BountyStacks fixes that by pricing the reward in dollars." |
| 0:09 | Landing: hero, $500 example panel, dollar-lock cards | "Post a bounty in dollars. Coingecko prices one Solana coin right now, and that quote decides exactly how much is locked on chain. A buffer inside the escrow keeps the payout steady if the price dips." |
| 0:29 | Explore: three funded devnet bounties | "Every bounty here is already funded. Three are open right now, at fifteen, ten and eight dollars." |
| 0:38 | $15 bounty: criteria, Dollar Lock line, escrow link | "This one is real: fifteen dollars, locked on devnet at the rate quoted when it was posted. One winner receives the whole escrow." |
| 0:49 | Phone: real tab navigation at 430px, 2x | "The same app on a phone, with Home, Explore, Post and Profile as real tabs. The dollar price, the live rate and the full escrow are all visible before you connect a wallet." |
| 1:04 | Post page: typing the brief and criteria | "Writing the brief is the whole spec: what you want, and the criteria you will judge it by. The quote updates as you set the reward, and the buffer is shown before anything is signed." |
| 1:22 | Post page: $10 reward, live rate, buffer, full escrow | "Name a dollar amount. The quote updates live, and the buffer and the full escrow are shown before you sign. One approval funds it on chain." |
| 1:33 | Verify: receipt of the real devnet settlement | "A Solana program holds the escrow, not us. When the work is accepted, one instruction releases the entire escrow to the winner and writes a receipt anyone can check on chain." |
| 1:44 | Outro: URL, devnet disclaimer, attribution | "BountyStacks. Do a thing. Get paid." |

The two wallet approvals are the only beats not in the cut: they need the phone's
owner to tap the wallet popup. To include them, record Connect -> Publish ->
Accept, save it as `docs/demo/raw/approval.mp4`, and re-run `npm run demo:build`.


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

## Social teaser (TikTok / Reels / X)

`docs/demo/social-teaser.mp4` — 47.3s (26 bars at 132 BPM), 1080x1920, 30fps,
burned captions, a male narration voice (`en-US-AndrewMultilingualNeural` at
+24% rate, with light EQ, compression and room so it reads spoken rather than
synthetic) and a generated 132 BPM bed, −14 LUFS. The lines are written short
and read at an unhurried pace (+38% outran the picture); the end card holds a
fourth bar so the CTA and disclaimer land before the cut. Built by
`npm run demo:social` (`npx tsx scripts/demo/social.ts`, `--voice` to
regenerate the narration) from the same real captures, never a mock-up.
The look is a poster in the reference-pin style: deep oxblood, forest and ink
plates, oversized stacked Arial Black headlines with one lime word, tilted
sticker pills overlapping the type, and every real capture framed as a tilted
cream print with a hard shadow. Headlines and stickers pop on the beat, spoken
captions land in a black pill, and a ticker runs along the bottom.

| Time | Beat | On screen |
|---|---|---|
| 0:00 | Hook | Oxblood plate: "YOUR BOUNTY LOST 33%." · "-33%" and "PRICED IN SOL" stickers |
| 0:04 | Dollar lock | "SO PRICE IT IN DOLLARS." · "LOCKED" / "NO INVOICES" stickers · tilted crop of the real bounty card ("Fix a broken link… $8", "Paid $8 · Price fell 7.3% · still paid in full") |
| 0:09 | Live quote | "COINGECKO QUOTES LIVE." · "LIVE" / "COINGECKO API" stickers · crop of the real escrow panel ("$10.00 locked", "0.18 SOL", "1 SOL = $56.48 · Powered by Coingecko API") |
| 0:15 | Steps | "POST. FUND. PAY." · "ONE POST. ONE ESCROW. ONE PAYOUT." · "NO INVOICES" / "NO CHASING" / "NO 30-DAY TERMS" stickers |
| 0:20 | Wallet sign-in | "CONNECT. SIGN IN." · "PHANTOM OR SOLFLARE" / "NO SIGN-UP" stickers · real composite of the app header and Phantom's popup: wallet chip with **Sign in**, then Phantom's **Sign Message** request (Confirm), then the chip showing **Disconnect** |
| 0:27 | Theme | "LIGHT. DARK." · dark-mode landing card, "LIGHT MODE" / "DARK MODE" stickers |
| 0:31 | Phone | "RUNS ON YOUR PHONE." · "HOME. EXPLORE. POST. PROFILE." · real 430px mobile capture in a tilted cream phone frame, "MOBILE READY" sticker |
| 0:35 | Verify | "ONE WINNER. FULL ESCROW." · real devnet receipt: $10, 0.173 SOL paid, $57.67 quote, 11% buffer · "PAID IN FULL" / "ON-CHAIN" stickers |
| 0:40 | End card | BOUNTYSTACKS · "DO A THING. GET PAID." · URL pill, QR, "Browse free, no wallet · Powered by Coingecko API · Solana devnet demo · No real money", "REAL DEVNET" / "NO MOCKUPS" stickers |

The wallet beat is the real Phantom flow, recorded twice in one run by
`npm run demo:capture:wallet` (`scripts/demo/capture-wallet.ts`) against the
running app: the app page and the Phantom popup are captured as two videos and
written to `docs/demo/raw/wallet-clips/` with timings in
`docs/demo/raw/wallet-timeline.json`. `npm run demo:approval`
(`scripts/demo/approval.ts`) lays the two recordings on one ink stage and cuts
them to the three beats above, writing `docs/demo/raw/approval.mp4` — the same
file the long cut uses. It is the **sign-in** message ("Sign in to BountyStacks
on Solana Devnet… This signature will not send a transaction"), not an escrow
funding; the wallet is the throwaway unfunded devnet wallet, so nothing is
mocked or implied. The wallet scene is wired to appear only when that file
exists. `docs/demo/social-teaser.srt` is the matching caption track.
