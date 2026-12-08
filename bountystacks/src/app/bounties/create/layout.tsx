import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Post a bounty — BountyStacks',
  description:
    'Name a dollar amount. Coingecko quotes SOL, the program locks the worker share plus a volatility cushion, and the worker is paid the dollars you promised.',
};

export default function CreateBountyLayout({ children }: { children: ReactNode }) {
  return children;
}
