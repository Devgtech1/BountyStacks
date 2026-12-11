'use client';

import { ReactNode, useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import { WalletAdapterNetwork, WalletReadyState } from '@solana/wallet-adapter-base';
import { clusterApiUrl } from '@solana/web3.js';
import { WALLET_ERROR_EVENT } from './connect-button';

export function SolanaWalletProvider({ children }: { children: ReactNode }) {
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl('devnet');
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet })],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider
        wallets={wallets}
        // Only a wallet that is present in the page is reconnected on load. A
        // merely "loadable" one (Solflare on any desktop browser) would
        // otherwise open its full-screen connector on page load, unprompted.
        autoConnect={async (adapter) => adapter.readyState === WalletReadyState.Installed}
        // Errors raised inside the provider (its own connect attempt, a dropped
        // wallet session) would otherwise never reach the button.
        onError={(error) => {
          window.dispatchEvent(
            new CustomEvent(WALLET_ERROR_EVENT, {
              detail: error instanceof Error ? error.message : String(error),
            })
          );
        }}
      >
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
