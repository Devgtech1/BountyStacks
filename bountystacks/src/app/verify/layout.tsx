import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Verify a completion — BountyStacks',
  description:
    'Check a public on-chain receipt: the dollars promised, the rate quoted, what the worker was paid and the cushion that was returned.',
};

export default function VerifyLayout({ children }: { children: ReactNode }) {
  return children;
}
