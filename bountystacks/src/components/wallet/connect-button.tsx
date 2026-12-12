'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletName, WalletReadyState } from '@solana/wallet-adapter-base';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { shortWallet } from '@/lib/format';

/** Fired after wallet sign-in or sign-out so data views can refresh. */
export const AUTH_EVENT = 'bountystacks:auth';

/** Fired with the message of an error the wallet provider raised on its own. */
export const WALLET_ERROR_EVENT = 'bountystacks:wallet-error';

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
 * So on a phone that has no adapter of its own we build the handoff ourselves
 * and open it with `target="_blank"`: the wallet app still launches, but this
 * tab keeps the app loaded, and Cancel or Back always works.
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

/** A prompt the user closed is not a failure worth explaining. */
function isCancellation(message: string) {
  return /reject|cancel|denied|dismiss|closed|not (approved|authorized|signed)/i.test(message);
}

/**
 * Chrome gates `localhost` behind a local-network-access permission. The wallet
 * adapter asks for it as well, but only once the wallet app has been opened,
 * and a WebSocket that is refused while the prompt is still up simply fails.
 * Asking here, from the tap, means the grant is in place before the launch.
 */
async function localNetworkPermission(): Promise<PermissionState | 'unsupported'> {
  for (const name of ['local-network-access', 'loopback-network']) {
    try {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      return status.state;
    } catch {
      // This browser does not know that permission name.
    }
  }
  return 'unsupported';
}

async function allowWalletLink(): Promise<boolean> {
  const state = await localNetworkPermission();
  if (state === 'unsupported' || state === 'granted') return true;
  if (state === 'denied') return false;

  try {
    // Any request to the loopback address raises the browser's own prompt.
    await fetch('http://localhost/', { mode: 'no-cors', cache: 'no-store' });
  } catch {
    // A refused connection still means the permission was asked for.
  }

  return (await localNetworkPermission()) !== 'denied';
}

export function ConnectButton() {
  const { publicKey, connected, connecting, disconnect, signMessage, wallets, wallet, connect, select } =
    useWallet();
  const { connection } = useConnection();
  const { setVisible } = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [links, setLinks] = useState<Handoff[]>([]);
  const [pendingConnect, setPendingConnect] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  // Set when the user opens the standard picker, so that picking a wallet is
  // treated as consent to open it. A wallet remembered from an earlier visit
  // must never do that by itself.
  const pickerOpened = useRef(false);
  // The wallet we have already asked, so a re-render cannot ask twice.
  const askedWallet = useRef<string | null>(null);

  // The Mobile Wallet Adapter exists on Android only. Any wallet injected into
  // this page (a wallet's own in-app browser, or an extension) can approve
  // without it.
  const mobileWallet = wallets.find((item) => item.adapter.name === MOBILE_WALLET_ADAPTER) ?? null;
  const walletInPage = wallets.some(
    (item) => item.adapter.name !== MOBILE_WALLET_ADAPTER && item.readyState === WalletReadyState.Installed
  );
  // A phone whose wallet lives in an app: the adapter is the only way to ask it
  // without sending the user into that wallet's browser.
  const useMobileWallet = mounted && isPhoneBrowser() && !walletInPage && Boolean(mobileWallet);

  const handleError = useCallback(
    (reason: unknown) => {
      const message = reason instanceof Error ? reason.message : String(reason);
      setPendingConnect(false);
      askedWallet.current = null;
      if (isCancellation(message)) return;
      setError(message);
      // A phone gets the message in the sheet, next to a way to try again;
      // desktop surfaces it as-is.
      if (isPhoneBrowser()) setSheetOpen(true);
      else alert(`Could not reach the wallet: ${message}`);
    },
    []
  );

  useEffect(() => {
    setMounted(true);
    setLinks(handoffLinks(window.location.href));
  }, []);

  useEffect(() => {
    const onWalletError = (event: Event) => handleError((event as CustomEvent<string>).detail);
    window.addEventListener(WALLET_ERROR_EVENT, onWalletError);
    return () => window.removeEventListener(WALLET_ERROR_EVENT, onWalletError);
  }, [handleError]);

  useEffect(() => {
    if (!connected) return;
    setPendingConnect(false);
    setError(null);
    setSheetOpen(false);
    askedWallet.current = null;
  }, [connected]);

  // The user chose a wallet in the standard picker. An adapter that is present
  // in the page is connected by the provider itself; anything else (Solflare's
  // web connector, for one) needs an explicit request.
  useEffect(() => {
    if (!pickerOpened.current || !wallet || connected) return;
    pickerOpened.current = false;
    if (wallet.readyState === WalletReadyState.Installed) return;
    connect().catch(handleError);
  }, [wallet, connected, connect, handleError]);

  // Asking the Mobile Wallet Adapter is a two-step thing: it has to be the
  // selected wallet before connect() can reach it, and selecting is a state
  // update, so the request continues here.
  useEffect(() => {
    if (!pendingConnect || !wallet || connected) return;
    if (wallet.adapter.name !== MOBILE_WALLET_ADAPTER) return;
    if (askedWallet.current === MOBILE_WALLET_ADAPTER) return;
    askedWallet.current = MOBILE_WALLET_ADAPTER;
    connect().catch(handleError);
  }, [pendingConnect, wallet, connected, connect, handleError]);

  // If the wallet never answers (app closed, no wallet installed, session
  // dropped) the button must not stay disabled for good.
  useEffect(() => {
    if (!pendingConnect) return;
    const timer = window.setTimeout(() => {
      setPendingConnect(false);
      askedWallet.current = null;
      setError('Your wallet did not answer. Open the wallet app once, then try again.');
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [pendingConnect]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  // Show the connected wallet's spendable balance, and keep it current when
  // the wallet sends or receives SOL.
  useEffect(() => {
    if (!publicKey) {
      setBalance(null);
      return;
    }

    let cancelled = false;

    const read = () => {
      connection
        .getBalance(publicKey, 'confirmed')
        .then((lamports) => {
          if (!cancelled) setBalance(lamports);
        })
        .catch(() => {
          if (!cancelled) setBalance(null);
        });
    };

    void read();
    const subscription = connection.onAccountChange(
      publicKey,
      (info) => {
        if (!cancelled) setBalance(info.lamports);
      },
      'confirmed'
    );

    return () => {
      cancelled = true;
      void connection.removeAccountChangeListener(subscription);
    };
  }, [connection, publicKey]);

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
      const address = publicKey.toBase58();
      const challenge = await fetch('/api/auth/challenge', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: address }),
      }).then((response) => response.json());

      if (!challenge.message) throw new Error(challenge.error || 'Could not create a sign-in challenge');

      const signature = await signMessage(new TextEncoder().encode(challenge.message));
      const result = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          wallet: address,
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

  /** One tap: select the Mobile Wallet Adapter, then ask it to authorize. */
  function connectMobileWallet() {
    setError(null);
    setSheetOpen(false);
    askedWallet.current = null;
    setPreparing(true);

    void (async () => {
      const allowed = await allowWalletLink();
      setPreparing(false);

      if (!allowed) {
        setError(
          'Your browser is blocking this page from reaching your wallet. Open the lock icon next to the address, allow “Local network access”, then try again.'
        );
        setSheetOpen(true);
        return;
      }

      setPendingConnect(true);
      if (wallet?.adapter.name !== MOBILE_WALLET_ADAPTER)
        select(MOBILE_WALLET_ADAPTER as WalletName<'Mobile Wallet Adapter'>);
    })();
  }

  function connectWallet() {
    setError(null);

    // A phone with a wallet app: the wallet is the only place to approve, so
    // go straight there instead of showing a list of browsers.
    if (useMobileWallet) {
      connectMobileWallet();
      return;
    }

    // A phone with no adapter at all (iOS Safari, for one) can only hand the
    // page to a wallet's own browser.
    if (mounted && isPhoneBrowser() && !walletInPage) {
      setLinks(handoffLinks(window.location.href));
      setSheetOpen(true);
      return;
    }

    pickerOpened.current = true;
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

                {error ? (
                  <p role="alert" className="mt-2 text-sm leading-6" style={{ color: '#ef4444' }}>
                    {error}
                  </p>
                ) : null}

                {mobileWallet ? (
                  <>
                    <p className="muted mt-2 text-sm leading-6">
                      Your wallet app opens on its own approval screen, then brings you straight back
                      here. The browser may ask once to allow connections to apps on this device —
                      that is how this page reaches your wallet. Nothing is typed and nothing is
                      charged.
                    </p>

                    <button
                      className="btn btn-primary mt-3 flex w-full justify-center"
                      onClick={connectMobileWallet}
                    >
                      Open my wallet
                    </button>
                  </>
                ) : (
                  <p className="muted mt-2 text-sm leading-6">
                    Pick the wallet you have. It opens in that wallet&rsquo;s own browser, where you
                    approve the connection. This page stays open either way.
                  </p>
                )}

                <p className="muted mt-4 text-xs leading-5">
                  {mobileWallet ? 'Or use the wallet you have:' : 'Choose a wallet:'}
                </p>

                {links.map((link) => (
                  <a
                    key={link.name}
                    className="btn btn-secondary mt-2 flex w-full justify-center"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setSheetOpen(false)}
                  >
                    {link.name}
                  </a>
                ))}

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

    const waiting = preparing || pendingConnect || (mounted && connecting);

    return (
      <>
        <button className="btn btn-primary" disabled={waiting} onClick={connectWallet}>
          {waiting ? 'Waiting for wallet…' : 'Connect wallet'}
        </button>
        {sheet}
      </>
    );
  }

  const address = publicKey!.toBase58();
  const balanceLabel = balance === null ? '— SOL' : `${(balance / 1e9).toFixed(3)} SOL`;

  if (!authenticated) {
    return (
      <div className="wallet-chip" title={address}>
        <span className="wallet-chip-address">{shortWallet(address)}</span>
        <span className="wallet-chip-balance">{balanceLabel}</span>
        <button className="wallet-chip-action" disabled={busy} onClick={signIn}>
          {busy ? 'Signing…' : 'Sign in'}
        </button>
      </div>
    );
  }

  return (
    <div className="wallet-chip" title={address}>
      <span className="wallet-chip-address">{shortWallet(address)}</span>
      <span className="wallet-chip-balance">{balanceLabel}</span>
      <button className="wallet-chip-action" onClick={signOut}>
        Disconnect
      </button>
    </div>
  );
}
