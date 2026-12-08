'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { shortWallet } from '@/lib/format';

/** Fired after wallet sign-in or sign-out so data views can refresh. */
export const AUTH_EVENT = 'bountystacks:auth';

type InjectedWindow = {
  phantom?: { solana?: { isPhantom?: boolean } };
  solflare?: { isSolflare?: boolean };
  solana?: { isPhantom?: boolean; isSolflare?: boolean };
};

/**
 * A phone browser has no wallet extension, so the adapter's Phantom/Solflare
 * buttons have nothing to bind to and tapping them does nothing at all. The
 * documented way in is Phantom's browse deep link, which opens this exact page
 * inside Phantom's own browser, where the wallet *is* injected.
 */
function phantomBrowseUrl(url: string) {
  return `https://phantom.com/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(url)}`;
}

export function ConnectButton() {
  const { publicKey, connected, disconnect, signMessage } = useWallet();
  const { setVisible } = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [phoneWithoutWallet, setPhoneWithoutWallet] = useState(false);
  const [showPhoneHelp, setShowPhoneHelp] = useState(false);
  const [browseHref, setBrowseHref] = useState('');

  useEffect(() => {
    const injected = window as unknown as InjectedWindow;
    const hasWallet = Boolean(
      injected.phantom?.solana?.isPhantom ||
        injected.solflare?.isSolflare ||
        injected.solana?.isPhantom ||
        injected.solana?.isSolflare
    );
    const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    setPhoneWithoutWallet(isPhone && !hasWallet);
    setBrowseHref(phantomBrowseUrl(window.location.href));
  }, []);

  useEffect(() => {
    if (!showPhoneHelp) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowPhoneHelp(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPhoneHelp]);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/auth/session', { cache: 'no-store' })
      .then((response) => response.json())
      .then((data: { authenticated?: boolean; wallet?: string }) => {
        if (cancelled) return;
        setAuthenticated(
          Boolean(connected && data.authenticated && publicKey && data.wallet === publicKey.toBase58())
        );
      })
      .catch(() => {
        if (!cancelled) setAuthenticated(false);
      });

    return () => {
      cancelled = true;
    };
  }, [connected, publicKey]);

  async function signIn() {
    if (!publicKey || !signMessage) return;

    setBusy(true);

    try {
      const wallet = publicKey.toBase58();
      const challenge = await fetch('/api/auth/challenge', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet }),
      }).then((response) => response.json());

      if (!challenge.message) throw new Error(challenge.error || 'Could not create a sign-in challenge');

      const signature = await signMessage(new TextEncoder().encode(challenge.message));
      const result = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          wallet,
          message: challenge.message,
          signature: (await import('bs58')).default.encode(signature),
        }),
      });

      if (!result.ok) throw new Error((await result.json()).error || 'Wallet verification failed');

      setAuthenticated(true);
      window.dispatchEvent(new Event(AUTH_EVENT));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Wallet sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
    window.dispatchEvent(new Event(AUTH_EVENT));
    await disconnect();
  }

  function openWallets() {
    if (phoneWithoutWallet) {
      setShowPhoneHelp(true);
      return;
    }
    setVisible(true);
  }

  if (!connected) {
    // The panel is portalled to <body> on purpose. This button lives in the
    // site header, and the header keeps an identity transform from its entry
    // animation (fill-mode `both`), which makes it the containing block for
    // `position: fixed` descendants: without the portal the sheet is clipped to
    // the 72px header strip and is impossible to read or tap.
    const phoneHelp =
      showPhoneHelp && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="phone-wallet-title"
              onClick={() => setShowPhoneHelp(false)}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 60,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                background: 'rgba(8,10,14,.55)',
                padding: '0 0 12px',
              }}
            >
              <div
                className="card"
                onClick={(event) => event.stopPropagation()}
                style={{ width: 'min(430px, calc(100% - 20px))', padding: 20 }}
              >
                <h2 id="phone-wallet-title" className="text-lg font-bold">
                  Connect on your phone
                </h2>
                <p className="muted mt-2 text-sm leading-6">
                  Your browser has no wallet in it yet. Open this page inside Phantom and the
                  connect button will work there.
                </p>

                <a
                  className="btn btn-primary mt-4 w-full justify-center"
                  href={browseHref}
                  onClick={() => setShowPhoneHelp(false)}
                >
                  Open this page in Phantom
                </a>

                <p className="muted mt-3 text-xs leading-5">
                  Prefer a laptop? Install the Phantom extension in Chrome and connect there. New
                  to wallets? Phantom is free and this site is a devnet demo — no real money.
                </p>

                <button
                  className="muted mt-4 w-full text-sm underline-offset-2 hover:underline"
                  onClick={() => setShowPhoneHelp(false)}
                >
                  Cancel
                </button>
              </div>
            </div>,
            document.body
          )
        : null;

    return (
      <>
        <button className="btn btn-primary" onClick={openWallets}>
          Connect wallet
        </button>
        {phoneHelp}
      </>
    );
  }

  if (!authenticated) {
    return (
      <button className="btn btn-primary" disabled={busy} onClick={signIn}>
        {busy ? 'Signing…' : `Sign in · ${shortWallet(publicKey!.toBase58())}`}
      </button>
    );
  }

  return (
    <button className="btn btn-secondary" onClick={signOut}>
      {shortWallet(publicKey!.toBase58())} · Sign out
    </button>
  );
}
