'use client';
import { ReactNode, useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import { WalletAdapterNetwork, WalletReadyState } from '@solana/wallet-adapter-base';
import { clusterApiUrl } from '@solana/web3.js';
export function SolanaWalletProvider({children}:{children:ReactNode}) { const endpoint=process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl('devnet'); const wallets=useMemo(()=>[new PhantomWalletAdapter(),new SolflareWalletAdapter({network: WalletAdapterNetwork.Devnet})],[]); return <ConnectionProvider endpoint={endpoint}><WalletProvider wallets={wallets} autoConnect={async (adapter)=>adapter.readyState===WalletReadyState.Installed}><WalletModalProvider>{children}</WalletModalProvider></WalletProvider></ConnectionProvider>; }
