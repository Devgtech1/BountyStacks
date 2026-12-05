import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import '@solana/wallet-adapter-react-ui/styles.css';
import { ThemeProvider } from '@/components/layout/theme-provider';
import { SolanaWalletProvider } from '@/components/wallet/wallet-provider';
import { Navbar } from '@/components/layout/navbar';
import { SiteFooter } from '@/components/layout/footer';
import { MobileTabBar } from '@/components/layout/mobile-tab-bar';

export const metadata: Metadata = {
  title: 'BountyStacks — Do a thing. Get paid.',
  description:
    'Post a bounty in dollars. The money is locked before anyone starts, and it is paid the moment you approve. Dollar-priced work on Solana devnet.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <SolanaWalletProvider>
            <Navbar />
            <main>{children}</main>
            <SiteFooter />
            <MobileTabBar />
          </SolanaWalletProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
