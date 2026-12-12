'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, LockKeyhole, RefreshCw } from 'lucide-react';
import { MIN_REWARD_LAMPORTS, bountyPda, createBountyInstruction } from '@/lib/solana/instructions';
import { sendInstructions } from '@/lib/solana/send';
import { quoteBounty } from '@/lib/pricing/quote';
import { formatSol, formatUsd } from '@/lib/format';
import { CoingeckoAttribution } from '@/components/coingecko/attribution';
import { ConnectButton } from '@/components/wallet/connect-button';

const CATEGORIES = ['CODING', 'DESIGN', 'DOCS', 'BUG_FIX'] as const;

type PriceQuote = {
  usd: number;
  change24h: number | null;
  cushion: number;
  source: 'coingecko' | 'fallback';
  updatedAt: string;
};

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

export default function CreateBounty() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<string>('CODING');
  const [description, setDescription] = useState('');
  const [criteria, setCriteria] = useState('');
  const [deadline, setDeadline] = useState('');
  const [usd, setUsd] = useState('25');
  const [price, setPrice] = useState<PriceQuote | null>(null);
  const [priceError, setPriceError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [funded, setFunded] = useState<{ id: string; signature: string } | null>(null);

  async function loadPrice() {
    setRefreshing(true);
    try {
      const response = await fetch('/api/price', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load the live rate.');
      setPrice(data as PriceQuote);
      setPriceError('');
    } catch (cause) {
      setPriceError(cause instanceof Error ? cause.message : 'Could not load the live rate.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadPrice();
    const timer = setInterval(() => void loadPrice(), 60_000);
    return () => clearInterval(timer);
  }, []);

  const quote = useMemo(
    () => (price ? quoteBounty(Number(usd), price.usd, price.cushion) : null),
    [usd, price]
  );

  const usdValue = Number(usd);
  const usdLooksValid = Number.isFinite(usdValue) && usdValue >= 5;
  const escrowTooSmall = quote !== null && quote.escrowLamports < MIN_REWARD_LAMPORTS;
  const canQuote = quote !== null && usdLooksValid && !escrowTooSmall;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');

    if (!wallet.publicKey) {
      setError('Connect your wallet first.');
      return;
    }

    if (!price || !quote || !canQuote) {
      setError('Wait for a live rate, then set a reward of at least $5.');
      return;
    }

    const criteriaList = criteria
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (criteriaList.length === 0) {
      setError('Add at least one acceptance criterion.');
      return;
    }

    if (criteriaList.length > 20) {
      setError('Use at most 20 acceptance criteria.');
      return;
    }

    const deadlineDate = new Date(deadline);

    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setError('Choose a deadline in the future.');
      return;
    }

    setBusy(true);

    try {
      const session = await fetch('/api/auth/session', { cache: 'no-store' });
      const sessionData = await session.json();

      if (!session.ok || sessionData.wallet !== wallet.publicKey.toBase58()) {
        throw new Error('Sign in with your wallet first using the button above.');
      }

      const bountyId = BigInt(Date.now());
      const bounty = bountyPda(wallet.publicKey, bountyId);
      const signature = await sendInstructions(connection, wallet, [
        createBountyInstruction({
          creator: wallet.publicKey,
          bountyId,
          rewardLamports: quote.escrowLamports,
          deadline: BigInt(Math.floor(deadlineDate.getTime() / 1000)),
        }),
      ]);

      setMessage('Escrow funded on Solana. Saving your bounty…');

      const response = await fetch('/api/bounties', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: bounty.toBase58(),
          bountyId: bountyId.toString(),
          title,
          summary,
          description,
          category,
          acceptanceCriteria: criteriaList,
          deadline: deadlineDate.toISOString(),
          rewardLamports: quote.escrowLamports.toString(),
          usdCents: quote.usdCents,
          priceCents: quote.priceCents,
          cushionBps: quote.cushionBps,
          txSignature: signature,
        }),
      });
      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Could not save the bounty.');

      setMessage('');
      setFunded({ id: bounty.toBase58(), signature });
    } catch (submitError) {
      setError(describeError(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell" style={{ padding: '52px 0 90px' }}>
      <div className="mb-7">
        <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
          Dollar Lock
        </p>
        <h1 className="mt-2 text-3xl font-extrabold">Post a bounty</h1>
        <p className="muted mt-2">
          Name a dollar reward. We convert it at the live Coingecko rate and lock the SOL on-chain, with a small
          volatility buffer so a price swing cannot shortchange the worker.
        </p>
      </div>

      {(!wallet.connected || !wallet.publicKey) && (
        <div className="card mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <b className="block text-sm">Connect a wallet to post</b>
            <p className="muted mt-1 text-[13px] leading-6">
              You need a wallet to lock the reward. It takes one signature, and nothing moves until you post.
            </p>
          </div>
          <div className="shrink-0">
            <ConnectButton />
          </div>
        </div>
      )}

      {funded ? (
        <div className="card p-7 md:p-9" role="status">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={26} style={{ color: 'var(--green)' }} />
            <h2 className="text-2xl font-extrabold">Funded on-chain</h2>
          </div>
          <p className="muted mt-3 text-sm leading-6">
            Your escrow is live on Solana devnet. The winner receives the full escrow the moment you pick them.
          </p>
          <div className="mt-5 rounded-xl border p-4 text-sm" style={{ borderColor: 'var(--line)' }}>
            <div className="flex justify-between gap-3">
              <span className="muted">Locked</span>
              <strong>{quote ? `${formatSol(Number(quote.escrowLamports) / 1e9)} SOL` : '—'}</strong>
            </div>
            <div className="flex justify-between gap-3 mt-2">
              <span className="muted">Bounty</span>
              <span className="font-semibold break-all">{title}</span>
            </div>
          </div>
          <a
            href={`https://explorer.solana.com/tx/${funded.signature}?cluster=devnet`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block text-xs font-semibold break-all"
            style={{ color: 'var(--green)' }}
          >
            View the funding transaction on Solana Explorer →
          </a>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href={`/bounties/${funded.id}`} className="btn btn-primary">
              View your bounty
            </Link>
            <Link href="/bounties" className="btn btn-secondary">
              Back to explore
            </Link>
          </div>
        </div>
      ) : (
      <div className="grid lg:grid-cols-[1.7fr_1fr] gap-6">
        <form className="card p-6 md:p-8 space-y-5" onSubmit={submit}>
          <label className="block text-sm font-semibold">
            Title
            <input
              className="field mt-2"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={5}
              maxLength={100}
              placeholder="e.g. Fix login redirect bug"
            />
          </label>

          <label className="block text-sm font-semibold">
            Short summary
            <input
              className="field mt-2"
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              required
              minLength={5}
              maxLength={180}
              placeholder="A short description shown on the browse page"
            />
          </label>

          <div>
            <span className="text-sm font-semibold">Category</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {CATEGORIES.map((option) => (
                <button
                  type="button"
                  key={option}
                  onClick={() => setCategory(option)}
                  className="btn"
                  style={{
                    background: category === option ? 'var(--green-soft)' : 'var(--surface)',
                    color: category === option ? 'var(--green)' : 'var(--muted)',
                  }}
                >
                  {option.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm font-semibold">
            Description
            <textarea
              className="field mt-2 min-h-28"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
              minLength={20}
              maxLength={10000}
              placeholder="Explain what needs to be done."
            />
          </label>

          <label className="block text-sm font-semibold">
            Acceptance criteria
            <textarea
              className="field mt-2 min-h-28"
              value={criteria}
              onChange={(event) => setCriteria(event.target.value)}
              required
              placeholder="One criterion per line"
            />
            <span className="muted text-xs">Each line becomes a separate review criterion.</span>
          </label>

          <label className="block text-sm font-semibold">
            Deadline
            <input
              type="datetime-local"
              className="field mt-2"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              required
              min={new Date(Date.now() + 3_600_000).toISOString().slice(0, 16)}
            />
          </label>

          <div className="rounded-2xl border p-5" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <LockKeyhole size={15} style={{ color: 'var(--green)' }} />
                Dollar-priced escrow
              </span>
              <button
                type="button"
                onClick={() => void loadPrice()}
                className="muted inline-flex items-center gap-1.5 text-[11px] font-semibold"
                disabled={refreshing}
              >
                <RefreshCw size={12} className={refreshing ? 'animate-spin' : undefined} />
                {refreshing ? 'Refreshing' : 'Refresh rate'}
              </button>
            </div>

            <label className="mt-3 block text-sm font-semibold">
              Reward (USD)
              <div className="relative mt-2">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold" style={{ color: 'var(--muted)' }}>
                  $
                </span>
                <input
                  type="number"
                  step="1"
                  min="5"
                  inputMode="decimal"
                  className="field"
                  style={{ paddingLeft: 30 }}
                  value={usd}
                  onChange={(event) => setUsd(event.target.value)}
                  required
                />
              </div>
            </label>

            <div className="mt-3 text-xs leading-6" aria-live="polite">
              {price ? (
                <>
                  <span className="muted">
                    1 SOL = {formatUsd(price.usd, 2)}
                    {price.change24h !== null
                      ? ` (${price.change24h >= 0 ? '+' : ''}${price.change24h.toFixed(1)}% today)`
                      : ''}
                    {' · '}
                  </span>
                  {price.source === 'coingecko' ? (
                    <CoingeckoAttribution />
                  ) : (
                    <span className="muted">indicative rate — live Coingecko feed unavailable</span>
                  )}
                </>
              ) : (
                <span className="muted">{priceError || 'Loading the live rate…'}</span>
              )}
            </div>

            {quote && (
              <div className="mt-4 space-y-2 border-t pt-4 text-sm" style={{ borderColor: 'var(--line)' }}>
                <div className="flex justify-between gap-3">
                  <span className="muted">Dollar amount · locked</span>
                  <strong>{formatUsd(quote.usdCents / 100, 2)}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="muted">
                    Buffer inside the escrow ({(quote.cushionBps / 100).toFixed(0)}%)
                  </span>
                  <strong>{formatSol(Number(quote.cushionLamports) / 1e9)} SOL</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="muted">Winner receives · full escrow</span>
                  <strong>{formatSol(Number(quote.escrowLamports) / 1e9)} SOL</strong>
                </div>
              </div>
            )}

            {escrowTooSmall && (
              <p className="mt-3 text-xs" style={{ color: '#b45309' }}>
                That is below the minimum escrow. Raise the dollar reward a little.
              </p>
            )}
          </div>

          <button className="btn btn-primary w-full" disabled={busy || !canQuote}>
            {busy
              ? 'Funding escrow…'
              : quote
                ? `Create and lock ${formatSol(Number(quote.escrowLamports) / 1e9)} SOL`
                : 'Create and fund bounty'}
          </button>

          {message && (
            <p role="status" className="text-sm rounded-xl p-4" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
              {error}
            </p>
          )}
        </form>

        <aside className="card p-6 h-fit">
          <h2 className="font-bold text-xl">How Dollar Lock works</h2>
          <ol className="mt-5 space-y-4 text-sm leading-6">
            <li>
              <b>1. You promise dollars.</b>
              <p className="muted mt-1">The worker sees a dollar amount, not a moving crypto number.</p>
            </li>
            <li>
              <b>2. We lock crypto plus a cushion.</b>
              <p className="muted mt-1">
                The cushion is sized from recent volatility, so an ordinary dip cannot shortchange the worker.
              </p>
            </li>
            <li>
              <b>3. The winner gets all of it.</b>
              <p className="muted mt-1">
                Pick a winner and the full escrow leaves the program in one transaction. The buffer is paid with the
                reward, so a price move does not come out of the worker&rsquo;s pocket.
              </p>
            </li>
          </ol>

          <div className="mt-6 rounded-xl p-4 text-xs leading-6" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
            Free to post. The only cost is the Solana network fee. Devnet only — no real money.
          </div>

          <Link href="/bounties" className="block mt-5 text-sm font-semibold" style={{ color: 'var(--green)' }}>
            Back to explore
          </Link>
        </aside>
      </div>
      )}
    </div>
  );
}
