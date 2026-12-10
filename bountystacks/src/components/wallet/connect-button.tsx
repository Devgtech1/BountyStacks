'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import type { Wallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { shortWallet } from '@/lib/format';

/** Fired after wallet sign-in or sign-out so data views can refresh. */
export const AUTH_EVENT = 'bountystacks:auth';

type Handoff = { name: string; href: string };

function isPhoneBrowser() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/**
 * Wallet apps are reached with a "universal link": the same page URL, prefixed
 * with the wallet's own domain. The wallet's adapter opens it with
 * `window.location.href`, which throws this tab away. If the wallet app is not
 * installed, that URL is the wallet vendor's download page, so the user ends up
 * stranded on solflare.com (or phantom.com) with no way back to the bounty.
 *
 * So on a phone we build the handoff ourselves and open it with
 * `target="_blank"`: the wallet app still launches, but this tab keeps the app
 * loaded, and Cancel or Back always works.
 */
function handoffLinks(pageUrl: string): Handoff[] {
  const url = encodeURIComponent(pageUrl);
  const ref = encodeURIComponent(pageUrl);

  return [
    { name: 'Phantom', href: `https://phantom.app/ul/browse/${url}?ref=${ref}` },
    { name: 'Solflare', href: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` },
  ];
}

/** Name wallet-adapter-react gives the Mobile Wallet Adapter it adds on Android. */
const MOBILE_WALLET_ADAPTER = 'Mobile Wallet Adapter';

/**
 * True when a wallet can approve the connection *here*, without moving the
 * page into a wallet's own browser.
 *
 * - `Installed` means the page already runs inside a wallet (its in-app
 *   browser injects the provider) or an extension is present, so tapping the
 *   wallet in the normal picker approves in place.
 * - On Android, wallet-adapter-react adds the Mobile Wallet Adapter, which
 *   opens the wallet app, asks the user to approve, and returns to this tab.
 *   That is the "authorize this site" flow, not a browser hand-off.
 *
 * Only iOS Safari with no wallet context is left, and there the hand-off is
 * the only way a wallet can be reached at all.
 */
function canAuthorizeInPlace(wallets: Wallet[]) {
  return wallets.some(
    (wallet) =>
      wallet.adapter.name === MOBILE_WALLET_ADAPTER ||
      wallet.readyState === WalletReadyState.Installed
  );
}

export function ConnectButton() {
  const { publicKey, connected, disconnect, signMessage, wallets } = useWallet();
  const { setVisible } = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [phone, setPhone] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [links, setLinks] = useState<Handoff[]>([]);

  useEffect(() => {
    setPhone(isPhoneBrowser());
    setLinks(handoffLinks(window.location.href));
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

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
    if (phone && !canAuthorizeInPlace(wallets)) {
      // Build fresh links: the user may have navigated since mount.
      setLinks(handoffLinks(window.location.href));
      setSheetOpen(true);
      return;
    }
    setVisible(true);
  }

  if (!connected) {
    // Portalled to <body> because this button sits in the site header, whose
    // entry animation leaves an identity transform behind (fill-mode `both`).
    // That makes the header the containing block for `position: fixed`, which
    // clips the sheet to the 72px header strip.
    const sheet =
      sheetOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="wallet-sheet-title"
              onClick={() => setSheetOpen(false)}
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
                <h2 id="wallet-sheet-title" className="text-lg font-bold">
                  Connect a wallet
                </h2>
                <p className="muted mt-2 text-sm leading-6">
                  Pick the wallet you have. It opens in that wallet&rsquo;s own browser, where you
                  approve the connection. This page stays open either way.
                </p>

                {links.map((link) => (
                  <a
                    key={link.name}
                    className="btn btn-primary mt-3 flex w-full justify-center"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setSheetOpen(false)}
                  >
                    {link.name}
                  </a>
                ))}

                <button
                  className="btn btn-secondary mt-3 flex w-full justify-center"
                  onClick={() => {
                    setSheetOpen(false);
                    setVisible(true);
                  }}
                >
                  Another wallet
                </button>

                <p className="muted mt-3 text-xs leading-5">
                  No wallet installed yet? The wallet you pick will offer its download page in the
                  new tab. Nothing is charged here — this is a devnet demo.
                </p>

                <button
                  className="muted mt-3 w-full text-sm underline-offset-2 hover:underline"
                  onClick={() => setSheetOpen(false)}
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
        {sheet}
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
