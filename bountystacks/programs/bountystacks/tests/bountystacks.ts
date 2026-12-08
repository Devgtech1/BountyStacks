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

const USD_CENTS = 2_500; // $25
const PRICE_CENTS = 5_600; // $56.00 per SOL
const CUSHION_BPS = 1_200; // 12%

describe('BountyStacks Dollar Lock lifecycle', () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Bountystacks as Program<Bountystacks>;
  const creator = provider.wallet.publicKey;
  const contributor = Keypair.generate();
  const otherWallet = Keypair.generate();
  let nextTaskId = new BN(Date.now());

  const sha = (value: string): number[] =>
    Array.from(createHash('sha256').update(value).digest());

  /** Reproduce the program's integer quote so the test and the program agree. */
  function quote(
    usdCents = USD_CENTS,
    priceCents = PRICE_CENTS,
    cushionBps = CUSHION_BPS,
  ): { worker: BN; escrow: BN; floor: BN } {
    const worker = new BN(usdCents)
      .mul(new BN(LAMPORTS_PER_SOL))
      .div(new BN(priceCents));
    const escrow = worker
      .mul(new BN(10_000 + cushionBps))
      .add(new BN(9_999))
      .div(new BN(10_000));
    const floor = worker.mul(new BN(10_000)).div(new BN(10_000 + cushionBps));
    return { worker, escrow, floor };
  }

  function taskId(): BN {
    nextTaskId = nextTaskId.addn(1);
    return nextTaskId;
  }

  function taskPda(id: BN): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('task'), creator.toBuffer(), id.toArrayLike(Buffer, 'le', 8)],
      program.programId,
    )[0];
  }

  function submissionPda(task: PublicKey, wallet: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('submission'), task.toBuffer(), wallet.toBuffer()],
      program.programId,
    )[0];
  }

  function completionPda(task: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('completion'), task.toBuffer()],
      program.programId,
    )[0];
  }

  async function createTask(
    id: BN,
    options: {
      deadlineOffsetSeconds?: number;
      usdCents?: number;
      priceCents?: number;
      cushionBps?: number;
      escrow?: BN;
    } = {},
  ): Promise<PublicKey> {
    const {
      deadlineOffsetSeconds = 3600,
      usdCents = USD_CENTS,
      priceCents = PRICE_CENTS,
      cushionBps = CUSHION_BPS,
      escrow,
    } = options;

    const task = taskPda(id);
    const deadline = new BN(Math.floor(Date.now() / 1000) + deadlineOffsetSeconds);
    const rewardLamports = escrow ?? quote(usdCents, priceCents, cushionBps).escrow;

    await program.methods
      .createTask(
        id,
        sha(`requirements-${id.toString()}`),
        rewardLamports,
        new BN(usdCents),
        new BN(priceCents),
        cushionBps,
        deadline,
      )
      .accounts({ creator, task, systemProgram: SystemProgram.programId })
      .rpc();

    return task;
  }

  async function submit(task: PublicKey, text = 'private submission content hash'): Promise<PublicKey> {
    const submission = submissionPda(task, contributor.publicKey);

    await program.methods
      .submitSolution(sha(text))
      .accounts({
        submitter: contributor.publicKey,
        task,
        submission,
        systemProgram: SystemProgram.programId,
      })
      .signers([contributor])
      .rpc();

    return submission;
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
   * Wait until the validator's clock passes the task deadline. A fixed sleep is
   * flaky because the local validator's clock drifts from wall-clock time.
   */
  async function waitUntilExpired(task: PublicKey): Promise<void> {
    const account = await program.account.task.fetch(task);
    const deadline = account.deadline.toNumber();

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const info = await provider.connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY);
      if (info && info.data.length >= 40) {
        const unixTimestamp = Number(info.data.readBigInt64LE(32));
        if (unixTimestamp > deadline) return;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    throw new Error('The validator clock did not pass the task deadline.');
  }

  before(async () => {
    for (const wallet of [contributor, otherWallet]) {
      const signature = await provider.connection.requestAirdrop(
        wallet.publicKey,
        2 * LAMPORTS_PER_SOL,
      );
      const latest = await provider.connection.getLatestBlockhash();
      await provider.connection.confirmTransaction(
        { signature, ...latest },
        'confirmed',
      );
    }
  });

  it('pays the quoted dollars, refunds the cushion and records the receipt', async () => {
    const id = taskId();
    const q = quote();
    const task = await createTask(id);
    const submission = await submit(task);
    const completion = completionPda(task);

    const beforeBalance = await provider.connection.getBalance(contributor.publicKey);
    await program.methods
      .acceptSubmission(q.worker)
      .accounts({
        creator,
        task,
        submission,
        winner: contributor.publicKey,
        completion,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    const afterBalance = await provider.connection.getBalance(contributor.publicKey);

    assert.equal(afterBalance - beforeBalance, q.worker.toNumber());

    const record = await program.account.completionRecord.fetch(completion);
    assert.equal(record.winner.toBase58(), contributor.publicKey.toBase58());
    assert.equal(record.rewardPaid.toString(), q.worker.toString());
    assert.equal(record.refunded.toString(), q.escrow.sub(q.worker).toString());
    assert.equal(record.usdCents.toNumber(), USD_CENTS);
    assert.equal(record.priceCents.toNumber(), PRICE_CENTS);
    assert.equal(record.cushionBps, CUSHION_BPS);

    await expectFailure(
      program.methods
        .acceptSubmission(q.worker)
        .accounts({
          creator,
          task,
          submission,
          winner: contributor.publicKey,
          completion,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      'already in use',
    );
  });

  it('rejects a payout below the cushion floor', async () => {
    const id = taskId();
    const q = quote();
    const task = await createTask(id);
    const submission = await submit(task);

    await expectFailure(
      program.methods
        .acceptSubmission(q.floor.subn(1))
        .accounts({
          creator,
          task,
          submission,
          winner: contributor.publicKey,
          completion: completionPda(task),
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      'PayoutBelowMinimum',
    );
  });

  it('rejects a payout above the escrowed balance', async () => {
    const id = taskId();
    const q = quote();
    const task = await createTask(id);
    const submission = await submit(task);

    await expectFailure(
      program.methods
        .acceptSubmission(q.escrow.addn(1))
        .accounts({
          creator,
          task,
          submission,
          winner: contributor.publicKey,
          completion: completionPda(task),
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      'PayoutAboveEscrow',
    );
  });

  it('rejects escrow smaller than the quote plus cushion', async () => {
    const id = taskId();
    const q = quote();

    await expectFailure(
      createTask(id, { escrow: q.worker }),
      'EscrowBelowQuote',
    );
  });

  it('rejects a dollar reward whose escrow is below the on-chain minimum', async () => {
    const id = taskId();

    await expectFailure(
      createTask(id, { usdCents: 100, escrow: quote(100).escrow }),
      'RewardBelowMinimum',
    );
  });

  it('rejects a zero SOL price', async () => {
    const id = taskId();
    const task = taskPda(id);
    const deadline = new BN(Math.floor(Date.now() / 1000) + 3600);

    await expectFailure(
      program.methods
        .createTask(id, sha('zero price'), new BN(0), new BN(USD_CENTS), new BN(0), CUSHION_BPS, deadline)
        .accounts({ creator, task, systemProgram: SystemProgram.programId })
        .rpc(),
      'InvalidPrice',
    );
  });

  it('prevents the creator from submitting to their own task', async () => {
    const id = taskId();
    const task = await createTask(id);
    const submission = submissionPda(task, creator);

    await expectFailure(
      program.methods
        .submitSolution(sha('self submission'))
        .accounts({
          submitter: creator,
          task,
          submission,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      'CreatorCannotSubmit',
    );
  });

  it('refunds an expired task when no contributor submitted', async () => {
    const id = taskId();
    const task = await createTask(id, { deadlineOffsetSeconds: 5 });
    await waitUntilExpired(task);

    await program.methods
      .refundExpiredTask()
      .accounts({ creator, task })
      .rpc();

    const account = await program.account.task.fetch(task);
    assert.deepEqual(account.status, { refunded: {} });
  });

  it('prevents a refund after a contributor has submitted work', async () => {
    const id = taskId();
    const task = await createTask(id, { deadlineOffsetSeconds: 5 });
    await submit(task, 'work submitted before expiry');

    await waitUntilExpired(task);
    await expectFailure(
      program.methods.refundExpiredTask().accounts({ creator, task }).rpc(),
      'SubmissionsExist',
    );
  });

  it('rejects an expiry refund signed by a wallet other than the creator', async () => {
    const id = taskId();
    const task = await createTask(id, { deadlineOffsetSeconds: 5 });
    await waitUntilExpired(task);

    await expectFailure(
      program.methods
        .refundExpiredTask()
        .accounts({ creator: otherWallet.publicKey, task })
        .signers([otherWallet])
        .rpc(),
      'Unauthorized',
    );
  });
});
