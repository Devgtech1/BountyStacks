import * as anchor from '@coral-xyz/anchor';
import { BN, Program, AnchorError } from '@coral-xyz/anchor';
import type { Bountystacks } from '../../../target/types/bountystacks';
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_CLOCK_PUBKEY,
  SystemProgram,
} from '@solana/web3.js';
import { strict as assert } from 'assert';
import { createHash } from 'crypto';

const REWARD = new BN(0.25 * LAMPORTS_PER_SOL);

describe('BountyStacks escrow lifecycle', () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Bountystacks as Program<Bountystacks>;
  const creator = provider.wallet.publicKey;
  const contributor = Keypair.generate();
  const otherWallet = Keypair.generate();
  let nextBountyId = new BN(Date.now());

  const sha = (value: string): number[] =>
    Array.from(createHash('sha256').update(value).digest());

  function bountyId(): BN {
    nextBountyId = nextBountyId.addn(1);
    return nextBountyId;
  }

  function bountyPda(creatorKey: PublicKey, id: BN): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('task'), creatorKey.toBuffer(), id.toArrayLike(Buffer, 'le', 8)],
      program.programId,
    )[0];
  }

  function submissionPda(bounty: PublicKey, wallet: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('submission'), bounty.toBuffer(), wallet.toBuffer()],
      program.programId,
    )[0];
  }

  function completionPda(bounty: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('completion'), bounty.toBuffer()],
      program.programId,
    )[0];
  }

  async function createBounty(
    options: {
      id?: BN;
      reward?: BN;
      deadlineOffsetSeconds?: number;
    } = {},
  ): Promise<{ bounty: PublicKey; id: BN }> {
    const id = options.id ?? bountyId();
    const reward = options.reward ?? REWARD;
    const deadlineOffsetSeconds = options.deadlineOffsetSeconds ?? 3600;
    const bounty = bountyPda(creator, id);
    const deadline = new BN(Math.floor(Date.now() / 1000) + deadlineOffsetSeconds);

    await program.methods
      .createBounty(id, reward, deadline)
      .accounts({ creator, bounty, systemProgram: SystemProgram.programId })
      .rpc();

    return { bounty, id };
  }

  async function submit(bounty: PublicKey, text = 'private submission content hash'): Promise<PublicKey> {
    const submission = submissionPda(bounty, contributor.publicKey);

    await program.methods
      .submitSolution(sha(text))
      .accounts({
        submitter: contributor.publicKey,
        bounty,
        submission,
        systemProgram: SystemProgram.programId,
      })
      .signers([contributor])
      .rpc();

    return submission;
  }

  async function selectWinner(
    bounty: PublicKey,
    winner = contributor.publicKey,
    signer: Keypair | null = null,
  ): Promise<void> {
    const submission = submissionPda(bounty, winner);

    await program.methods
      .selectWinner(winner)
      .accounts({
        creator: signer?.publicKey ?? creator,
        bounty,
        submission,
        winner,
        completion: completionPda(bounty),
        systemProgram: SystemProgram.programId,
      })
      .signers(signer ? [signer] : [])
      .rpc();
  }

  async function expectFailure(
    action: Promise<unknown>,
    expectedText: string,
  ): Promise<void> {
    try {
      await action;
      assert.fail(`Expected transaction to fail with ${expectedText}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const anchorCode = (error as AnchorError)?.error?.errorCode?.code;
      assert(
        message.includes(expectedText) || anchorCode === expectedText,
        `Expected ${expectedText}, received: ${message}`,
      );
    }
  }

  /**
   * Wait until the validator's clock passes the bounty deadline. A fixed sleep
   * is flaky because the local validator's clock drifts from wall-clock time.
   */
  async function waitUntilExpired(bounty: PublicKey): Promise<void> {
    const account = await program.account.task.fetch(bounty);
    const deadline = account.deadline.toNumber();

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const info = await provider.connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY);
      if (info && info.data.length >= 40) {
        const unixTimestamp = Number(info.data.readBigInt64LE(32));
        if (unixTimestamp > deadline) return;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    throw new Error('The validator clock did not pass the bounty deadline.');
  }

  before(async () => {
    for (const wallet of [contributor, otherWallet]) {
      const signature = await provider.connection.requestAirdrop(
        wallet.publicKey,
        2 * LAMPORTS_PER_SOL,
      );
      const latest = await provider.connection.getLatestBlockhash();
      await provider.connection.confirmTransaction({ signature, ...latest }, 'confirmed');
    }
  });

  it('locks the full reward in a fresh escrow account', async () => {
    const { bounty, id } = await createBounty();
    const account = await program.account.task.fetch(bounty);

    assert.equal(account.creator.toBase58(), creator.toBase58());
    assert.equal(account.bountyId.toString(), id.toString());
    assert.equal(account.rewardLamports.toString(), REWARD.toString());
    assert.equal(account.deadline.toNumber() > Math.floor(Date.now() / 1000), true);
    assert.equal(account.submissionCount, 0);
    assert.deepEqual(account.status, { open: {} });

    const balance = await provider.connection.getBalance(bounty);
    assert(balance >= REWARD.toNumber(), 'escrow account should hold the reward');
  });

  it('pays the winner the full escrow and cannot pay twice', async () => {
    const { bounty } = await createBounty();
    await submit(bounty);

    const before = await provider.connection.getBalance(contributor.publicKey);
    await selectWinner(bounty);
    const after = await provider.connection.getBalance(contributor.publicKey);

    assert.equal(after - before, REWARD.toNumber());

    const record = await program.account.completionRecord.fetch(completionPda(bounty));
    assert.equal(record.winner.toBase58(), contributor.publicKey.toBase58());
    assert.equal(record.rewardPaid.toString(), REWARD.toString());
    assert.equal(record.refunded.toString(), '0');

    const account = await program.account.task.fetch(bounty);
    assert.deepEqual(account.status, { completed: {} });

    await expectFailure(selectWinner(bounty), 'already in use');
  });

  it('rejects a winner selected by anyone other than the poster', async () => {
    const { bounty } = await createBounty();
    await submit(bounty);

    await expectFailure(selectWinner(bounty, contributor.publicKey, otherWallet), 'Unauthorized');
  });

  it('rejects a payout to a wallet that never submitted', async () => {
    const { bounty } = await createBounty();
    await submit(bounty);

    // A submission PDA for this wallet cannot exist, so the account check fails
    // before the payout.
    await expectFailure(selectWinner(bounty, otherWallet.publicKey), 'AccountNotInitialized');
  });

  it('rejects a bounty without any submissions', async () => {
    const { bounty } = await createBounty();

    await expectFailure(selectWinner(bounty, contributor.publicKey), 'AccountNotInitialized');
  });

  it('refunds the escrow after the deadline when nobody was paid', async () => {
    const { bounty } = await createBounty({ deadlineOffsetSeconds: 5 });
    await waitUntilExpired(bounty);

    await program.methods.refund().accounts({ creator, bounty }).rpc();

    const account = await program.account.task.fetch(bounty);
    assert.deepEqual(account.status, { refunded: {} });
  });

  it('refuses a refund before the deadline', async () => {
    const { bounty } = await createBounty();

    await expectFailure(
      program.methods.refund().accounts({ creator, bounty }).rpc(),
      'DeadlineNotPassed',
    );
  });

  it('refuses a refund once work has been submitted', async () => {
    const { bounty } = await createBounty({ deadlineOffsetSeconds: 5 });
    await submit(bounty, 'work submitted before expiry');

    await waitUntilExpired(bounty);
    await expectFailure(
      program.methods.refund().accounts({ creator, bounty }).rpc(),
      'SubmissionsExist',
    );
  });

  it('refuses a refund signed by a wallet other than the poster', async () => {
    const { bounty } = await createBounty({ deadlineOffsetSeconds: 5 });
    await waitUntilExpired(bounty);

    await expectFailure(
      program.methods
        .refund()
        .accounts({ creator: otherWallet.publicKey, bounty })
        .signers([otherWallet])
        .rpc(),
      'Unauthorized',
    );
  });

  it('refuses a reward below the on-chain minimum', async () => {
    const id = bountyId();
    const bounty = bountyPda(creator, id);
    const deadline = new BN(Math.floor(Date.now() / 1000) + 3600);

    await expectFailure(
      program.methods
        .createBounty(id, new BN(1), deadline)
        .accounts({ creator, bounty, systemProgram: SystemProgram.programId })
        .rpc(),
      'RewardBelowMinimum',
    );
  });

  it('refuses a deadline in the past', async () => {
    const id = bountyId();
    const bounty = bountyPda(creator, id);
    const deadline = new BN(Math.floor(Date.now() / 1000) - 1);

    await expectFailure(
      program.methods
        .createBounty(id, REWARD, deadline)
        .accounts({ creator, bounty, systemProgram: SystemProgram.programId })
        .rpc(),
      'DeadlineMustBeFuture',
    );
  });

  it('refuses a poster who tries to submit to their own bounty', async () => {
    const { bounty } = await createBounty();
    const submission = submissionPda(bounty, creator);

    await expectFailure(
      program.methods
        .submitSolution(sha('self submission'))
        .accounts({
          submitter: creator,
          bounty,
          submission,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      'CreatorCannotSubmit',
    );
  });
});
