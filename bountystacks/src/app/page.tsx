import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import { BountyCard, type BountyCardData } from '@/components/bounty/bounty-card';
import { CoingeckoAttribution } from '@/components/coingecko/attribution';
import { getOpenBounties } from '@/lib/bounties';
import { formatPercent, formatSol, formatUsd } from '@/lib/format';
import { getSolPrice, type SolPrice } from '@/lib/pricing/sol';

export const dynamic = 'force-dynamic';

const proofs = [
  {
    icon: LockKeyhole,
    title: 'Money locked first',
    body: 'The cash sits in escrow before anyone starts. Not a promise.',
  },
  {
    icon: Zap,
    title: 'Approve means paid',
    body: 'One tap and it is sent. No second step, no thirty-day terms.',
  },
  {
    icon: ShieldCheck,
    title: 'The price cannot shrink your pay',
    body: 'Bounties are priced in dollars. If the coin dips, a buffer covers it.',
  },
];

const steps = [
  ['01', 'Say what you need', 'Write it like a text to a friend. Pick a dollar amount. We handle the coin part.'],
  ['02', 'Someone does it', 'They can see the money is already there, which is why good people show up.'],
  ['03', 'You approve, they are paid', 'One tap. The receipt is public, and anyone can check it.'],
];

const questions: [string, string][] = [
  [
    'What if the work is bad?',
    'You do not approve, so nothing is paid and the money comes back to you. If you are stuck, open a dispute and a person looks at it.',
  ],
  [
    'Do I need to know about crypto?',
    'No. You pick a dollar amount. The wallet part happens once, and we do the rest.',
  ],
  [
    'What does it cost?',
    'Free to post, free to get paid. The only cost is the network fee, a fraction of a cent.',
  ],
];

const EXAMPLE_USD = 250;
const EXAMPLE_DROP = 0.073;

/** The worked example on the price panel, recomputed from the live price. */
function exampleMath(price: SolPrice) {
  const lockedUsd = EXAMPLE_USD;
  const lockedSol = lockedUsd / price.usd;
  const payoutPrice = price.usd * (1 - EXAMPLE_DROP);
  const payoutUsd = lockedSol * payoutPrice;

  return { lockedUsd, lockedSol, payoutPrice, payoutUsd };
}

function PricePanel({ price }: { price: SolPrice }) {
  const math = exampleMath(price);

  return (
    <div className="card overflow-hidden">
      {[
        ['Agreed price', formatUsd(EXAMPLE_USD, 2)],
        ['Locked when posted', `${formatSol(math.lockedSol)} SOL (${formatUsd(math.lockedUsd, 2)})`],
        ['Quoted at posting', formatUsd(price.usd, 2)],
        ['Buffer inside the escrow', formatPercent(price.cushion)],
        ['Winner receives', `${formatSol(math.lockedSol)} SOL · the whole escrow`],
        [`If SOL drops ${(EXAMPLE_DROP * 100).toFixed(1)}%`, `${formatUsd(math.payoutUsd, 2)} of value`],
      ].map(([label, value], index, rows) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-3 px-4 py-3 text-[13px]"
          style={{
            borderBottom: index === rows.length - 1 ? undefined : '1px dashed var(--line)',
            background: index === 4 ? 'var(--surface)' : undefined,
          }}
        >
          <span className="muted">{label}</span>
          <b className="tabular-nums" style={{ color: label === 'Winner receives' ? 'var(--green)' : undefined }}>
            {value}
          </b>
        </div>
      ))}
    </div>
  );
}

function HeroArt({ bounty, price }: { bounty?: BountyCardData; price: SolPrice }) {
  const amount = bounty
    ? bounty.usdCents && bounty.usdCents > 0
      ? bounty.usdCents / 100
      : bounty.rewardSol * price.usd
    : EXAMPLE_USD;
  const sol = bounty ? (bounty.workerSol ?? bounty.rewardSol) : amount / price.usd;
  const shown = formatUsd(amount, Number.isInteger(amount) ? 0 : 2);
  const title = bounty?.title ?? 'Design a logo for my coffee shop';
  const category = bounty ? bounty.category.replace('_', ' ') : 'Design';
  const footer = bounty ? 'open now' : 'example';

  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <div className="card p-5 pb-12">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[.12em]">
          <span className="muted">{category}</span>
          <span className="muted">{footer}</span>
        </div>
        <h3 className="mt-2 text-lg font-extrabold leading-snug">{title}</h3>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-[34px] font-black tracking-[-.04em]">{shown}</span>
          <span className="muted text-xs">≈ {formatSol(sol)} SOL</span>
        </div>
        <span
          className="mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ background: 'var(--green-soft)', color: 'var(--green)' }}
        >
          <LockKeyhole size={12} /> {shown} locked · {formatPercent(price.cushion)} price buffer
        </span>
      </div>

      <div className="card absolute -bottom-7 right-2 flex items-center gap-3 p-3 pr-4 sm:-right-4">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: 'var(--green)', color: '#062417' }}>
          <CheckCircle2 size={15} />
        </span>
        <span>
          <b className="block text-[13px]">Paid {shown}</b>
          <span className="muted text-[11px]">Price fell 7.3% · still paid in full</span>
        </span>
      </div>
    </div>
  );
}

export default async function Home() {
  const [bounties, price] = await Promise.all([getOpenBounties(), getSolPrice()]);
  const money = { usdPerSol: price.usd, cushion: price.cushion };
  const hero = bounties[0];
  const preview = bounties.slice(0, 3);

  return (
    <div className="overflow-hidden">
      <section className="shell grid gap-14 pb-20 pt-12 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:pb-24 lg:pt-16">
        <div className="max-w-xl">
          <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
            Good work deserves real pay
          </p>
          <h1 className="mt-4 text-5xl font-black leading-[1.02] tracking-[-.055em] sm:text-6xl lg:text-[68px]">
            Do a thing.
            <br />
            Get paid.
          </h1>
          <p className="muted mt-6 max-w-lg text-base leading-8 sm:text-lg">
            Post a bounty in dollars. The money is locked before anyone starts, and it is paid the moment you approve.
            No invoices, no chasing, no “it’s coming next week”.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/bounties" className="btn btn-primary min-h-12 whitespace-nowrap">
              Browse bounties <ArrowRight size={17} />
            </Link>
            <Link href="/bounties/create" className="btn btn-secondary min-h-12 whitespace-nowrap">
              Post a bounty <ArrowUpRight size={17} />
            </Link>
          </div>
          <p className="muted mt-5 text-xs">
            Looking around is free. No wallet needed.{' '}
            {/* A plain anchor: /prototype.html is a static file, and Link would
                prefetch a nonexistent RSC route for it (a 404 in the console). */}
            <a
              href="/prototype.html"
              className="whitespace-nowrap font-semibold underline-offset-2 hover:underline"
              style={{ color: 'var(--green)' }}
            >
              Try it without a wallet →
            </a>
          </p>
        </div>

        <div className="pb-6">
          <HeroArt bounty={hero} price={price} />
          <p className="muted mt-11 text-center text-[11px]">
            Example payout · running on devnet, so no real money moves
          </p>
        </div>
      </section>

      <section className="shell">
        <div className="grid gap-0 border-y py-7 md:grid-cols-3" style={{ borderColor: 'var(--line)' }}>
          {proofs.map(({ icon: Icon, title, body }) => (
            <div key={title} className="proof-cell px-0 py-4 md:px-7 md:py-0">
              <div className="mb-3 grid h-7 w-7 place-items-center rounded-lg" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
                <Icon size={15} />
              </div>
              <b className="block text-[15px] tracking-[-.01em]">{title}</b>
              <p className="muted mt-1 text-[13px] leading-6">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="shell py-16 md:py-20">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-3xl font-black tracking-[-.035em] sm:text-4xl">Open right now</h2>
            <p className="muted mt-2 text-sm">
              {bounties.length > 0
                ? 'Every one of these is already funded.'
                : 'Nothing is open yet. Post the first bounty and it will show up here.'}
            </p>
          </div>
          {bounties.length > 0 ? (
            <Link href="/bounties" className="btn btn-secondary shrink-0">
              See all bounties <ArrowRight size={16} />
            </Link>
          ) : (
            <Link href="/bounties/create" className="btn btn-secondary shrink-0">
              Post a bounty <ArrowUpRight size={16} />
            </Link>
          )}
        </div>

        {preview.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {preview.map((bounty) => (
              <BountyCard key={bounty.id} bounty={bounty} money={money} />
            ))}
          </div>
        ) : (
          <div className="card px-6 py-12 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
              <Wallet size={22} />
            </div>
            <h3 className="mt-4 text-lg font-extrabold">The first bounty starts here.</h3>
            <p className="muted mx-auto mt-2 max-w-md text-sm leading-7">
              Pick a dollar amount, write the task like a text message, and the money is locked before anyone starts.
            </p>
            <Link href="/bounties/create" className="btn btn-primary mt-6">
              Post the first bounty <ArrowRight size={16} />
            </Link>
          </div>
        )}

        <p className="muted mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--green)' }} />
          {price.source === 'coingecko' ? (
            <>
              <span>
                1 SOL = {formatUsd(price.usd, 2)}
                {price.change24h !== null ? ` (${price.change24h >= 0 ? '+' : ''}${price.change24h.toFixed(1)}% today)` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <CoingeckoAttribution />
            </>
          ) : (
            <>Live price feed unavailable — showing an indicative rate, not a live Coingecko quote.</>
          )}
        </p>
      </section>

      <section className="border-y py-14" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
        <div className="shell">
          <h2 className="text-3xl font-black tracking-[-.035em] sm:text-4xl">How it works</h2>
          <div className="mt-7 grid gap-7 md:grid-cols-3">
            {steps.map(([number, title, body]) => (
              <div key={number}>
                <p className="text-[11px] font-black tracking-[.14em]" style={{ color: 'var(--green)' }}>{number}</p>
                <b className="mt-2 block text-base tracking-[-.02em]">{title}</b>
                <p className="muted mt-1.5 text-[13.5px] leading-6">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="shell py-16 md:py-20">
        <div
          className="grid items-center gap-8 rounded-[22px] border p-7 md:grid-cols-2 md:p-9"
          style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
        >
          <div>
            <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
              The part nobody else does
            </p>
            <h2 className="mt-3 text-2xl font-black leading-tight tracking-[-.035em] sm:text-3xl">
              You are owed dollars,
              <br />
              not a number of coins.
            </h2>
            <p className="muted mt-3 max-w-md text-sm leading-7">
              Most crypto jobs pay you in a coin. If it drops while you work, you lose money. Here the reward is a
              dollar amount, quoted live and locked with a volatility buffer built into the escrow. One winner receives
              the whole escrow.
            </p>
            <p className="muted mt-3 max-w-md text-[11.5px] leading-5">
              The buffer is {formatPercent(price.cushion)} of the escrow, so a small dip still leaves the payout close to
              the agreed dollars. If SOL falls further, the escrow is worth less in dollars, though the on-chain amount
              never changes. Rates are indicative and can move; nothing here is financial advice.
            </p>
            <p className="muted mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--green)' }} />
              <CoingeckoAttribution />
              <span aria-hidden="true">·</span>
              <span>Independent project — not affiliated with Coingecko.</span>
            </p>
          </div>
          <PricePanel price={price} />
        </div>
      </section>

      <section className="shell pb-16">
        <div className="grid gap-7 md:grid-cols-3">
          {questions.map(([question, answer]) => (
            <div key={question}>
              <b className="block text-sm tracking-[-.01em]">{question}</b>
              <p className="muted mt-1.5 text-[13px] leading-6">{answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
