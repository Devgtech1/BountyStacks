import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Profile — BountyStacks',
  description: 'Your bounties, your submissions, and the dollars you have earned or still owe.',
};

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
