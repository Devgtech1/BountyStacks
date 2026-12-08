import { Connection, clusterApiUrl } from '@solana/web3.js';
import { fetchWithRetry } from './retry-fetch';

const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl('devnet');

// A devnet RPC blip should retry, not fail the request: the sign-in and payout
// routes both read the cluster to verify a transaction.
export const solanaConnection = new Connection(endpoint, {
  commitment: 'confirmed',
  fetch: fetchWithRetry as unknown as typeof fetch,
});
