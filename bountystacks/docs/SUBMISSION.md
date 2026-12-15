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
| Program (devnet) | https://explorer.solana.com/address/AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH?cluster=devnet |
| Demo video | file ready at `docs/demo/demo-video.mp4` (1080p, 2:06, narrated, with a music bed) — upload as **Unlisted**, attach `docs/demo/demo-video.srt` as English subtitles, and paste the link here. `docs/demo/demo-video-captioned.mp4` is the same cut with the captions burned in, for autoplay-muted feeds |

## Full description

**The problem.** Freelance work in crypto is priced in the loudest currency. A bounty posted as “1 SOL” can lose a third of its value between the post and the payout. Workers notice, and they stop trusting the number. Posters notice too, and they over-collateralise just in case.

**What we built.** BountyStacks is a bounty board where the poster names a **dollar amount**. Dollar Lock turns that promise into a real escrow:

1. The poster types `$25`. Coingecko quotes SOL/USD and the app measures SOL's last seven days of volatility.
2. The app converts the dollars into lamports with integer arithmetic and locks the whole amount in one escrow account. A volatility-sized slice of that escrow (clamped to 6–20%) is the price buffer: it keeps the payout near the dollar target if SOL falls before the work is paid.
3. One wallet approval funds the escrow. The bounty page shows **Funded on-chain** with a link to the escrow account on Solana Explorer.
4. The poster picks one submission; the program pays that wallet the **entire escrow** in one transaction and writes a `CompletionRecord` with the dollar reward, the quote, the buffer and the amount paid. The winner sees the payout and its transaction link.
5. If nobody submitted by the deadline, the poster reclaims the escrow with a second approval.

The program is deliberately small and easy to audit: `create_bounty(bounty_id, reward, deadline)`, `submit_solution(solution_hash)`, `select_winner(winner_pubkey)`, `refund()`. Only the poster can select, only a wallet that submitted can win, the whole escrow is paid once, and the status flip plus the completion record make a double release impossible. The dollar quote is not trusted for custody; it is re-derived server-side when the bounty is posted and must equal the on-chain `reward` lamports exactly, with a sanity band against the live Coingecko rate.

**Why Coingecko is core.** Every dollar figure in the product comes from the Coingecko API, server-side only:

- `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` for the quote shown on the home page, Explore, the create form and the payout screen;
- `/coins/solana/market_chart?vs_currency=usd&days=7` for the daily closes used to size the volatility buffer;
- the same two endpoints power the server-side check that rejects a quote more than 40% away from the live rate.

The exact required attribution, **“Powered by Coingecko API”**, is rendered wherever price data appears and links to https://www.coingecko.com/en/api/. The key is sent as a header, never in a URL, and never reaches the browser. If Coingecko is unreachable the UI says so plainly and never attaches the attribution to the fallback number.

**Built for this hackathon (from 1 December).** Dollar Lock (program, quote math, buffer model), the dollar-first UI, the fund-on-chain and one-winner payout flow, the public receipt, Coingecko integration and compliance, wallet sign-in, private submissions, and the mobile tab navigation with Explore, Post and Profile as real pages.

**Try it in two minutes.** Open the app, browse the three funded demo bounties ($15, $10 and $8), open one and read the Dollar Lock line, then open **Verify** and paste the completed bounty ID `Fspaq8t4Zgc9eaQZ1wg32auY2PZnhzJJDvtXH6i31zNK` to see a real devnet settlement: dollars quoted from Coingecko, the full escrow paid to one winner.

**Honest limits.** Devnet only, test SOL, no real value, not audited. The dollar quote is verified when the bounty is posted; after that the escrow is a fixed amount of SOL, so a sharp fall can leave the winner below the dollar target even with the buffer. The next step is an on-chain price feed with a settlement instruction. Disputes are recorded but cannot move escrow yet. Details in `docs/IMPLEMENTATION_STATUS.md`.

## Checklist before hitting submit

- [ ] Demo video recorded (script: `docs/DEMO_SCRIPT.md`) and link pasted above.
- [ ] `COINGECKO_API_KEY` added to Vercel Production (optional; the public tier works).
- [ ] The three demo bounties are still open: https://bountystacks.vercel.app/bounties
- [ ] The Verify receipt above loads.

## Rule-by-rule check against the listing

| Listing requirement | Where it is satisfied |
| --- | --- |
| Built during the hackathon; existing project only with a new, clearly separate feature from 1 Dec, described in the README | Dollar Lock is the new feature. README → **What was built from 1 December 2026**. |
| One project, one track | Entered in **Consumer Apps** only. |
| Coingecko API data is a core part of the product | Spot quote and 7-day history drive the escrow, the buffer and every dollar figure. README → **How the Coingecko API is used**. |
| Uses Solana (wallet, transaction, program) | Anchor escrow program on devnet, wallet-signed transactions, public completion record. README → **How Solana is used**. |
| Never commit API keys; no fabricated results | `.env` is git-ignored and never appears in `git log --all`; `.env.example` holds placeholders only; no key in any tracked file. Every dollar figure and receipt is read from live data or the chain. |
| Live app or demo link | https://bountystacks.vercel.app |
| Public GitHub repo | https://github.com/Devgtech1/BountyStacks (public) |
| Demo video, up to 3 minutes, viewable by anyone with the link | `docs/demo/demo-video.mp4` — 1:49, silent-capture footage of the real app plus AI narration, showing desktop and phone layouts; upload unlisted and paste the link above. |
| README with setup steps and `.env.example` | Root `README.md` plus `bountystacks/README.md` → **Local setup**; `bountystacks/.env.example` committed. |
| README "How Coingecko API is used" | README → **How the Coingecko API is used (and attributed)**. |
| README "How Solana is used" | README → **How Solana is used**. |
| README: two to four screenshots or GIFs | `docs/screenshots/` — landing, phone layout, funded bounty, verify receipt. |
| README: what was built from 1 Dec onwards | README → **What was built from 1 December 2026**. |
| Coingecko data attributed wherever shown | `src/components/coingecko/attribution.tsx`, exact guide wording, linked, never on fallback data. |
| Not a slide deck / mock-up / template reskin | A working devnet app with a deployed program, a real settlement and a public receipt. |
| Judges can run it from the README | Setup steps, devnet program ID, `anchor test`, and `npx tsx scripts/e2e.ts`. |
