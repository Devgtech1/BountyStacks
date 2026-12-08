'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useWallet } from '@solana/wallet-adapter-react';
import { ArrowUpRight, ShieldCheck, Wallet } from 'lucide-react';
import { AUTH_EVENT, ConnectButton } from '@/components/wallet/connect-button';
import { formatUsd, shortWallet } from '@/lib/format';

type Dashboard = {
  wallet: string;
  contributor: {
    earnedLamports: string;
    earnedUsdCents?: number;
    completedCount: number;
    pendingCount: number;
    submissions: {
      id: string;
      bountyId: string;
      bountyTitle: string;
      status: string;
      submittedAt: string;
      rewardLamports: string;
      workerLamports?: string;
      usdCents?: number;
    }[];
  };
  creator: {
    openCount: number;
    bounties: {
      id: string;
      title: string;
      category: string;
      status: string;
      rewardLamports: string;
      workerLamports?: string;
      usdCents?: number;
      submissions: number;
    }[];
  };
};

const sol = (lamports: string) => (Number(lamports) / 1e9).toFixed(3);

export default function ProfilePage() {
  const { connected, publicKey } = useWallet();
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const bump = () => setTick((value) => value + 1);
    window.addEventListener(AUTH_EVENT, bump);
    return () => window.removeEventListener(AUTH_EVENT, bump);
  }, []);

  useEffect(() => {
    if (!connected || !publicKey) {
      setAuthenticated(false);
      setData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    (async () => {
      try {
        const sessionResponse = await fetch('/api/auth/session', { cache: 'no-store' });
        const session = await sessionResponse.json();
        const signedIn =
          sessionResponse.ok && session.authenticated && session.wallet === publicKey.toBase58();

        if (cancelled) return;
        setAuthenticated(Boolean(signedIn));

        if (!signedIn) {
          setData(null);
          return;
        }

        const response = await fetch('/api/dashboard', { cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Could not load your profile.');
        if (!cancelled) setData(payload as Dashboard);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [connected, publicKey, tick]);

  return (
    <div className="shell py-10 md:py-14">
      <p className="text-[11px] font-black uppercase tracking-[.18em]" style={{ color: 'var(--green)' }}>
        Your account
      </p>
      <h1 className="mt-3 text-4xl font-black tracking-[-.04em] sm:text-5xl">Profile</h1>
      <p className="muted mt-3 max-w-xl text-sm leading-7">
        Your wallet is your account. No email, no password, no form to fill in.
      </p>

      <section className="card mt-7 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
            style={{ background: 'var(--green-soft)', color: 'var(--green)' }}
          >
            <Wallet size={18} />
          </span>
          <div>
            <h2 className="text-lg font-extrabold">
              {connected && publicKey ? shortWallet(publicKey.toBase58()) : 'No wallet connected'}
            </h2>
            <p className="muted mt-1 text-sm leading-6">
              {authenticated
                ? 'Signed in. Everything below belongs to this wallet.'
                : connected
                  ? 'Sign a short message to finish signing in. It is free and does not move funds.'
                  : 'Connect a wallet to see your work, your bounties and your earnings.'}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <ConnectButton />
        </div>
      </section>

      {error && <div className="card mt-4 p-4 text-sm">{error}</div>}
      {loading && <p className="muted mt-4 text-sm">Loading your work…</p>}

      {!connected && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            ['1', 'Connect', 'Pick Phantom or Solflare. Nothing is charged.'],
            ['2', 'Sign in', 'One free signature proves the wallet is yours.'],
            ['3', 'Get to work', 'Your submissions and payouts show up here.'],
          ].map(([number, title, body]) => (
            <div className="card p-5" key={number}>
              <span className="text-[11px] font-black tracking-[.14em]" style={{ color: 'var(--green)' }}>
                {number}
              </span>
              <b className="mt-2 block text-sm">{title}</b>
              <p className="muted mt-1 text-[13px] leading-6">{body}</p>
            </div>
          ))}
        </div>
      )}

      {authenticated && data && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              [
                'Earned',
                data.contributor.earnedUsdCents && data.contributor.earnedUsdCents > 0
                  ? formatUsd(data.contributor.earnedUsdCents / 100)
                  : `${sol(data.contributor.earnedLamports)} SOL`,
              ],
              ['In review', String(data.contributor.pendingCount)],
              ['Completed', String(data.contributor.completedCount)],
              ['Posted', String(data.creator.bounties.length)],
            ].map(([label, value]) => (
              <div className="card p-4" key={label}>
                <p className="muted text-xs">{label}</p>
                <p className="mt-2 text-2xl font-black tracking-[-.03em]">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <section>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">Work you have done</h2>
                <Link href="/dashboard/contributor" className="text-xs font-bold" style={{ color: 'var(--green)' }}>
                  See all
                </Link>
              </div>
              <div className="mt-3 space-y-3">
                {data.contributor.submissions.length ? (
                  data.contributor.submissions.slice(0, 4).map((submission) => (
                    <article className="card p-4" key={submission.id}>
                      <div className="flex items-start justify-between gap-3">
                        <b className="text-sm">{submission.bountyTitle}</b>
                        <span className="muted text-[10px] font-bold uppercase tracking-wide">{submission.status}</span>
                      </div>
                      <p className="muted mt-1 text-xs">
                        {submission.usdCents && submission.usdCents > 0
                          ? `${formatUsd(submission.usdCents / 100)} reward`
                          : `${sol(submission.workerLamports ?? submission.rewardLamports)} SOL`}{' '}
                        · submitted {new Date(submission.submittedAt).toLocaleDateString()}
                      </p>
                      <Link
                        href={`/bounties/${submission.bountyId}`}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold"
                        style={{ color: 'var(--green)' }}
                      >
                        View bounty <ArrowUpRight size={13} />
                      </Link>
                    </article>
                  ))
                ) : (
                  <div className="card p-5 text-sm muted">
                    Nothing submitted yet.{' '}
                    <Link href="/bounties" className="font-bold" style={{ color: 'var(--green)' }}>
                      Find your first bounty →
                    </Link>
                  </div>
                )}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">Bounties you posted</h2>
                <Link href="/dashboard/creator" className="text-xs font-bold" style={{ color: 'var(--green)' }}>
                  See all
                </Link>
              </div>
              <div className="mt-3 space-y-3">
                {data.creator.bounties.length ? (
                  data.creator.bounties.slice(0, 4).map((bounty) => (
                    <article className="card p-4" key={bounty.id}>
                      <div className="flex items-start justify-between gap-3">
                        <b className="text-sm">{bounty.title}</b>
                        <span className="muted text-[10px] font-bold uppercase tracking-wide">{bounty.status}</span>
                      </div>
                      <p className="muted mt-1 text-xs">
                        {bounty.usdCents && bounty.usdCents > 0
                          ? `${formatUsd(bounty.usdCents / 100)} reward · `
                          : ''}
                        {bounty.category.replace('_', ' ')} · {bounty.submissions} submission
                        {bounty.submissions === 1 ? '' : 's'}
                      </p>
                      <Link
                        href={`/bounties/${bounty.id}`}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold"
                        style={{ color: 'var(--green)' }}
                      >
                        Manage bounty <ArrowUpRight size={13} />
                      </Link>
                    </article>
                  ))
                ) : (
                  <div className="card p-5 text-sm muted">
                    You have not posted a bounty yet.{' '}
                    <Link href="/bounties/create" className="font-bold" style={{ color: 'var(--green)' }}>
                      Post one →
                    </Link>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="card mt-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm">
              <ShieldCheck size={16} style={{ color: 'var(--green)' }} />
              <span className="muted">Every payment can be checked on Solana.</span>
            </div>
            <Link href="/verify" className="btn btn-secondary">
              Verify a receipt <ArrowUpRight size={15} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
