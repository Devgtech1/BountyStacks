import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Verify a completion — BountyStacks',
  description:
    'Check a public on-chain receipt: the dollar reward, the rate quoted, and the full escrow paid to one winner.',
};

export default function VerifyLayout({ children }: { children: ReactNode }) {
  return children;
}
