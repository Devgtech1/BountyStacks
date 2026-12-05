import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy — BountyStacks',
  description: 'What the BountyStacks devnet demo stores, why, and how to ask for it to be deleted.',
};

const sections: { title: string; body: ReactNode }[] = [
  {
    title: '1. The short version',
    body: (
      <>
        We collect the minimum needed to run a bounty board: your public wallet address and the things you post. No
        email, no password, no card, no identity documents. We do not sell personal data and we do not run advertising
        or tracking cookies.
      </>
    ),
  },
  {
    title: '2. What we store',
    body: (
      <>
        Your wallet address; a display name if you set one; a short-lived sign-in challenge (a nonce and its expiry);
        the title, summary, description, category, acceptance criteria and deadline of bounties you post; the content of
        submissions, encrypted at rest with AES-256-GCM, plus its hash and metadata; reports and disputes you file; and
        ordinary server logs such as IP address, user agent and timestamps, kept by our hosting provider.
      </>
    ),
  },
  {
    title: '3. What is public',
    body: (
      <>
        Solana devnet records — wallet addresses, escrow and payout transactions, and receipt hashes — are public by
        design and cannot be deleted by us. Bounty text is visible to anyone using the site. Do not put private
        information in a bounty description.
      </>
    ),
  },
  {
    title: '4. Why we use it',
    body: (
      <>
        To sign you in with a wallet signature, show and rank bounties, deliver submissions to the poster, pay the
        winner, handle reports and disputes, and keep the service working and secure. We do not use your data for
        advertising or profiling.
      </>
    ),
  },
  {
    title: '5. Cookies',
    body: (
      <>
        We set one cookie, <code className="text-[13px]">bountystacks_session</code>. It is httpOnly, SameSite=Lax,
        Secure in production, and expires after seven days. It holds a signed wallet address, not a password. There are
        no analytics, tracking or advertising cookies.
      </>
    ),
  },
  {
    title: '6. Who else sees it',
    body: (
      <>
        Supabase (PostgreSQL hosting), Vercel (application hosting and logs), Solana devnet RPC providers (public
        on-chain data), and GitHub if you open an issue. We call Coingecko from our own server, so your browser does not
        contact Coingecko and we do not send them your wallet address or personal data; only the public price request
        leaves our server.
      </>
    ),
  },
  {
    title: '7. How long we keep it',
    body: (
      <>
        Off-chain records are kept while the demo runs. Ask us to delete your off-chain data and we will, unless we need
        it to resolve a dispute or meet a legal obligation. On-chain records cannot be erased.
      </>
    ),
  },
  {
    title: '8. Your choices, children, and changes',
    body: (
      <>
        You can browse without connecting a wallet, disconnect at any time, and ask for access to or deletion of your
        off-chain data through a GitHub issue. The service is for adults (18+). If this policy changes we will update
        this page and its date. Contact:{' '}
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

export default function PrivacyPage() {
  return (
    <div className="shell max-w-3xl py-14 md:py-20">
      <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
        What we keep, and why
      </p>
      <h1 className="mt-3 text-4xl font-black tracking-[-.04em] sm:text-5xl">Privacy policy</h1>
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
        <Link href="/terms" className="hover:underline">
          Terms of use
        </Link>
      </div>
    </div>
  );
}
