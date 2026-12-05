# Coingecko API compliance

Checked against the Coingecko API Terms of Service (latest version 5 September 2025), the
Website Terms (12 August 2025) and the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## What we use

| Call | Where | Cache |
| --- | --- | --- |
| `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` | `src/lib/pricing/sol.ts` | 60 s |
| `GET /coins/solana/market_chart?vs_currency=usd&days=7` | `src/lib/pricing/sol.ts` | 30 min |

Both calls run on the server. The browser only talks to `/api/price`, which returns
`{ usd, change24h, cushion, source, updatedAt }` and nothing else.

## Obligation → implementation

| Requirement | Status | Where |
| --- | --- | --- |
| Display “Powered by Coingecko”, legible, ≥10px (API Terms 4.3) | Done | `src/components/coingecko/attribution.tsx`, used on the landing page and footer |
| Link the attribution to Coingecko (attribution guide) | Done | The component links to `https://www.coingecko.com/en/api` |
| Place it close to the data, without overloading the page | Done | Once beside the live rate, once in the footer |
| Never attribute data from another source to Coingecko | Done | Fallback responses say “not a live Coingecko quote”; mockups/prototypes are labelled “example, not live” |
| Do not imply endorsement, sponsorship or partnership (API Terms 4.4) | Done | “Independent project — not affiliated with Coingecko.” No “partner/official/endorsed” copy anywhere |
| Keep the API key secret (API Terms 8) | Done | Server-only env var, sent as a header, never a query string or `NEXT_PUBLIC_` value |
| Do not exceed rate limits / abuse the API (API Terms 4.2) | Done | One cached call per minute per endpoint family; no client fan-out |
| Cache refresh at least every 24h (API Terms 6.1.1) | Done | 60 s and 30 min |
| Do not sell, rent or redistribute API access (API Terms 4.1.6) | Done | We expose a single derived rate, not API access |
| User agreement + privacy policy that protect Coingecko (API Terms 7) | Done | `/terms`, `/privacy` |
| Disclose volatility and data limits, and disclaim Coingecko liability (API Terms 7(f), 12) | Done | `/terms` sections 3 and 6; inline “indicative rates, not financial advice” |
| Report a compromise immediately (API Terms 8.1) | Process | Contact Coingecko support if the key or a system is compromised |

## Known gaps and decisions

1. **Demo plan.** The app uses the free Demo plan. It is fine for a hackathon prototype, but the plan has call
   limits and is not a commercial licence. Move to a paid plan before charging for the product.
2. **Price snapshots.** Dollar Lock will store the USD amount and the SOL amount escrowed for each bounty so the
   receipt can show what was agreed. Those are transaction facts, not a price database, but they are derived from
   Coingecko data. Keep the snapshot to one number per bounty, and delete it on request.
3. **No logo.** Clause 4.3 mandates the text attribution; we use text only and do not download or modify the
   Coingecko logo. If a logo is added later, take it from the brand kit and keep the hyperlink.
4. **Other data sources.** If GeckoTerminal or another provider is added, it needs its own attribution. Do not
   reuse the Coingecko label for it.
5. **Not legal advice.** `/terms` and `/privacy` are plain-English drafts for a devnet prototype. Have a lawyer
   review them before a real-money launch.
