import { PublicKey } from '@solana/web3.js';
import { solanaConnection } from './connection';

/**
 * A checked, user-safe rejection from transaction verification. Anything else
 * thrown by `verifyProgramTransaction` (RPC or decoding failures) is an
 * infrastructure problem and must not be echoed to the browser.
 */
export class TransactionCheckError extends Error {}

/**
 * The fields we need from a compiled instruction. Legacy messages call these
 * `accounts`, versioned messages call them `accountKeyIndexes`; both index into
 * the account key list.
 */
type CompiledInstruction = {
  programIdIndex: number;
  accounts?: number[];
  accountKeyIndexes?: number[];
};

export function programId(): PublicKey {
  const value = process.env.NEXT_PUBLIC_SOLANA_PROGRAM_ID;

  if (!value || value === 'REPLACE_AFTER_ANCHOR_DEPLOY') {
    throw new Error('NEXT_PUBLIC_SOLANA_PROGRAM_ID is not configured');
  }

  return new PublicKey(value);
}

/**
 * Confirms that a transaction succeeded, was signed by the expected wallet,
 * invoked the BountyStacks program, and included the expected PDA.
 */
export async function verifyProgramTransaction(
  signature: string,
  signer: string,
  expectedAccount?: PublicKey
) {
  // A transaction the wallet just confirmed can take a moment to become
  // queryable on another RPC node, so poll briefly before giving up.
  let tx = null;

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    tx = await solanaConnection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });

    if (tx) break;
    if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  if (!tx || tx.meta?.err) {
    throw new TransactionCheckError('Transaction is missing, failed, or not confirmed.');
  }

  const message = tx.transaction.message;
  const messageKeys = message as unknown as {
    staticAccountKeys?: PublicKey[];
    accountKeys?: PublicKey[];
    header: { numRequiredSignatures: number };
  };
  const staticKeys = messageKeys.staticAccountKeys ?? messageKeys.accountKeys;

  if (!staticKeys) {
    throw new TransactionCheckError('Could not read transaction account keys.');
  }

  const loadedKeys = [
    ...(tx.meta?.loadedAddresses?.writable ?? []),
    ...(tx.meta?.loadedAddresses?.readonly ?? []),
  ];
  const allKeys = [...staticKeys, ...loadedKeys];
  const signerKey = new PublicKey(signer);
  const requiredSignatures = messageKeys.header.numRequiredSignatures;

  const signerPresent = staticKeys.some(
    (key, index) => key.equals(signerKey) && index < requiredSignatures
  );

  if (!signerPresent) {
    throw new TransactionCheckError('The connected wallet did not sign this transaction.');
  }

  const pid = programId();

  // Keys alone are not proof: any transaction can list the program id as an
  // extra account. Require an instruction whose program id is actually ours,
  // and (when a PDA is expected) that our instruction touches that PDA.
  const instructions = ((message as unknown as { compiledInstructions?: CompiledInstruction[] })
    .compiledInstructions ??
    (message as unknown as { instructions?: CompiledInstruction[] }).instructions ??
    []) as CompiledInstruction[];

  const invoking = instructions.filter((ix) => staticKeys[ix.programIdIndex]?.equals(pid));

  if (invoking.length === 0) {
    throw new TransactionCheckError('Transaction did not invoke the BountyStacks program.');
  }

  if (
    expectedAccount &&
    !invoking.some((ix) => {
      const indexes = ix.accountKeyIndexes ?? ix.accounts ?? [];
      return indexes.some((index) => allKeys[index]?.equals(expectedAccount));
    })
  ) {
    throw new TransactionCheckError('Transaction did not include the expected BountyStacks account.');
  }

  return tx;
}
