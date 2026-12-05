import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms of use — BountyStacks',
  description: 'The terms that apply when you use the BountyStacks devnet demo, including how Coingecko price data may be used.',
};

const sections: { title: string; body: ReactNode }[] = [
  {
    title: '1. What this is',
    body: (
      <>
        BountyStacks is a demo bounty board on Solana devnet, run by GTECH INNOVATION. One person posts a task priced in
        US dollars, another does it, and the reward sits in a Solana escrow program until the poster approves. Everything
        here is on devnet: tokens have no value, no real money is involved, and the program has not been audited.
      </>
    ),
  },
  {
    title: '2. Coingecko data and ownership',
    body: (
      <>
        Price and market data come from the Coingecko API. The Coingecko API, its data, and the Coingecko name and logo
        are the property of Gecko Labs Pte. Ltd. (&ldquo;Coingecko&rdquo;). BountyStacks is an independent project: it is
        not endorsed by, sponsored by, or operated by Coingecko, and Coingecko is not a party to any bounty, payment or
        dispute here. Your use of the data is also subject to Coingecko&rsquo;s{' '}
        <a
          className="underline underline-offset-2"
          href="https://www.coingecko.com/en/api_terms"
          target="_blank"
          rel="noopener noreferrer"
        >
          API Terms
        </a>{' '}
        and{' '}
        <a
          className="underline underline-offset-2"
          href="https://www.coingecko.com/en/terms"
          target="_blank"
          rel="noopener noreferrer"
        >
          Website Terms
        </a>
        . You agree to comply with those terms when you use the data, and we — not Coingecko — are responsible for how
        BountyStacks uses it.
      </>
    ),
  },
  {
    title: '3. No advice, and data can be wrong',
    body: (
      <>
        Prices are indicative, may be delayed, and can move quickly. Nothing on BountyStacks is financial, investment,
        legal, accounting or tax advice. A dollar amount on a bounty is a product term between the poster and the worker,
        not a promise about the value of SOL or any other token. We do not guarantee that the price feed will be
        available, timely or accurate, and you should not rely on it for a trading or investment decision.
      </>
    ),
  },
  {
    title: '4. Your side of the deal',
    body: (
      <>
        You must be 18 or older and legally able to enter a contract. You must not be resident in, or accessing the site
        from, a country subject to sanctions or listed in Coingecko&rsquo;s excluded countries. You will use the site
        lawfully, will not scrape, attack or overload it, will keep your wallet secure, will only post work you have the
        right to publish, and will pay a worker whose work you approve.
      </>
    ),
  },
  {
    title: '5. Devnet, and no real funds',
    body: (
      <>
        All escrow, payout and receipt activity happens on Solana devnet. Devnet tokens are test tokens with no market
        value. Do not send real SOL to any address shown here. Wallet addresses, transactions and receipt hashes are
        public by design.
      </>
    ),
  },
  {
    title: '6. Coingecko’s disclaimer',
    body: (
      <>
        Coingecko provides its API and data &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any
        kind. To the fullest extent permitted by law, Coingecko has no liability to you for BountyStacks, for any bounty
        or payment, or for any decision you make using price data. You agree not to bring a claim against Coingecko
        arising out of your use of BountyStacks.
      </>
    ),
  },
  {
    title: '7. Our liability',
    body: (
      <>
        This is an unaudited prototype provided as is. To the extent permitted by law, GTECH INNOVATION is not liable for
        indirect or consequential loss, lost profits, or loss of data, and our total liability is limited to the amount
        you paid us to use the demo, which is zero. Nothing here limits liability that cannot lawfully be limited.
      </>
    ),
  },
  {
    title: '8. Changes, ending use, and contact',
    body: (
      <>
        We may change, pause or stop the demo at any time. You can stop using it at any time. These terms are a
        plain-English draft for a hackathon prototype, not legal advice; have a lawyer review them before any
        real-money launch. Questions: open an issue at{' '}
        <a
          className="underline underline-offset-2"
          href="https://github.com/Devgtech1/BountyStacks/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          github.com/Devgtech1/BountyStacks
        </a>
        .
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <div className="shell max-w-3xl py-14 md:py-20">
      <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
        The boring but important part
      </p>
      <h1 className="mt-3 text-4xl font-black tracking-[-.04em] sm:text-5xl">Terms of use</h1>
      <p className="muted mt-4 text-sm leading-7">
        Last updated 5 December 2026. This is a plain-English draft for a devnet prototype, not legal advice.
      </p>

      <div className="mt-10 space-y-8">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="text-base font-extrabold tracking-[-.015em]">{section.title}</h2>
            <p className="muted mt-2 text-sm leading-7">{section.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap gap-6 border-t pt-6 text-xs" style={{ borderColor: 'var(--line)' }}>
        <Link href="/" className="font-semibold hover:underline">
          ← Back to BountyStacks
        </Link>
        <Link href="/privacy" className="hover:underline">
          Privacy policy
        </Link>
      </div>
    </div>
  );
}
