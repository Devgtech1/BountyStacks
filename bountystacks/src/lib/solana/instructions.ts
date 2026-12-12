import { Buffer } from 'buffer';
import { PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js';
import { resolveProgramId } from './program';

/** Minimum reward enforced by the on-chain program (0.05 SOL spam guard). */
export const MIN_REWARD_LAMPORTS = 50_000_000n;

/** Anchor instruction discriminators: sha256("global:<instruction>")[0..8]. */
const DISCRIMINATOR = {
  createBounty: Buffer.from([122, 90, 14, 143, 8, 125, 200, 2]),
  submitSolution: Buffer.from([203, 233, 157, 191, 70, 37, 205, 0]),
  selectWinner: Buffer.from([119, 66, 44, 236, 79, 158, 82, 51]),
  refund: Buffer.from([2, 96, 183, 251, 63, 208, 46, 46]),
} as const;

export function programId(): PublicKey {
  return resolveProgramId();
}

function u64(value: bigint): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(value);
  return buffer;
}

function i64(value: bigint): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigInt64LE(value);
  return buffer;
}

/** The bounty's escrow account. The seed prefix is `task` for history. */
export function bountyPda(creator: PublicKey, bountyId: bigint): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('task'), creator.toBuffer(), u64(bountyId)],
    programId()
  )[0];
}

/** The on-chain commitment for one contributor's private submission. */
export function submissionPda(bounty: PublicKey, submitter: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('submission'), bounty.toBuffer(), submitter.toBuffer()],
    programId()
  )[0];
}

/** The receipt written when a winner is paid. */
export function completionPda(bounty: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from('completion'), bounty.toBuffer()], programId())[0];
}

/**
 * Lock `rewardLamports` in escrow. `bountyId` only has to be unique for this
 * creator; the app uses the current time in milliseconds.
 */
export function createBountyInstruction(input: {
  creator: PublicKey;
  bountyId: bigint;
  /** The full amount the winner will receive, in lamports. */
  rewardLamports: bigint;
  deadline: bigint;
}): TransactionInstruction {
  if (input.rewardLamports < MIN_REWARD_LAMPORTS) {
    throw new Error('The reward is below the on-chain minimum.');
  }

  return new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: input.creator, isSigner: true, isWritable: true },
      { pubkey: bountyPda(input.creator, input.bountyId), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      DISCRIMINATOR.createBounty,
      u64(input.bountyId),
      u64(input.rewardLamports),
      i64(input.deadline),
    ]),
  });
}

export function submitSolutionInstruction(input: {
  submitter: PublicKey;
  bounty: PublicKey;
  solutionHash: Uint8Array;
}): TransactionInstruction {
  if (input.solutionHash.length !== 32) {
    throw new Error('Solution hash must be 32 bytes.');
  }

  return new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: input.submitter, isSigner: true, isWritable: true },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
      { pubkey: submissionPda(input.bounty, input.submitter), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([DISCRIMINATOR.submitSolution, Buffer.from(input.solutionHash)]),
  });
}

/**
 * Pay the full escrow to one contributor. The program checks that the signer is
 * the poster, the bounty is open, and the winner submitted work.
 */
export function selectWinnerInstruction(input: {
  creator: PublicKey;
  bounty: PublicKey;
  winner: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: input.creator, isSigner: true, isWritable: true },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
      { pubkey: submissionPda(input.bounty, input.winner), isSigner: false, isWritable: false },
      { pubkey: input.winner, isSigner: false, isWritable: true },
      { pubkey: completionPda(input.bounty), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([DISCRIMINATOR.selectWinner, input.winner.toBuffer()]),
  });
}

/** Return the escrow to the poster after the deadline, if nobody was paid. */
export function refundBountyInstruction(input: {
  creator: PublicKey;
  bounty: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: programId(),
    keys: [
      { pubkey: input.creator, isSigner: true, isWritable: true },
      { pubkey: input.bounty, isSigner: false, isWritable: true },
    ],
    data: Buffer.from(DISCRIMINATOR.refund),
  });
}
