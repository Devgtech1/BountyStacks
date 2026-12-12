import { PublicKey } from '@solana/web3.js';

/**
 * The deployed devnet program. A build may override it with
 * `NEXT_PUBLIC_PROGRAM_ID_OVERRIDE` (for a local validator, for example), but
 * the live address is the default so a deployment never depends on dashboard
 * configuration.
 */
export const DEFAULT_PROGRAM_ID = 'AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH';

export function resolveProgramId(): PublicKey {
  const value = process.env.NEXT_PUBLIC_PROGRAM_ID_OVERRIDE;

  if (!value || value === 'REPLACE_AFTER_ANCHOR_DEPLOY') {
    return new PublicKey(DEFAULT_PROGRAM_ID);
  }

  return new PublicKey(value);
}
