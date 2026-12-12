import { PublicKey } from '@solana/web3.js';
import { solanaConnection } from './connection';
import { programId } from './verify';

/**
 * Which of these escrow addresses are still owned by the deployed program?
 *
 * A bounty row is only usable if its escrow account exists and belongs to the
 * program the app is built against. This filters out rows left behind by an
 * earlier program deployment, so the marketplace never links to an escrow that
 * can no longer pay out. Returns `null` when the RPC call fails: the caller
 * should then keep its rows rather than hide the whole board.
 */
export async function liveEscrowIds(ids: string[]): Promise<Set<string> | null> {
  if (ids.length === 0) return new Set();

  let keys: PublicKey[];
  try {
    keys = ids.map((id) => new PublicKey(id));
  } catch {
    return null;
  }

  try {
    const accounts = await solanaConnection.getMultipleAccountsInfo(keys, 'confirmed');
    const pid = programId();
    const live = new Set<string>();

    accounts.forEach((account, index) => {
      if (account && account.owner.equals(pid)) live.add(ids[index]);
    });

    return live;
  } catch {
    return null;
  }
}
