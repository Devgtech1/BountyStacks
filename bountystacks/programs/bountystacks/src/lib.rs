use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

declare_id!("5n4acPr6EXFp1USWDxAtk3Fqiex9tsLa7yTK8wjHz4yg");

/// Smallest escrow the program will accept, in lamports. This is a spam guard,
/// not a dollar check; the dollar amount is what the poster actually promises.
pub const MIN_REWARD_LAMPORTS: u64 = 50_000_000;

/// Lamports in one SOL, used to turn a cent-denominated quote into lamports.
pub const LAMPORTS_PER_SOL: u64 = 1_000_000_000;

/// Highest volatility cushion the program will accept, in basis points (50%).
pub const MAX_CUSHION_BPS: u16 = 5_000;

#[program]
pub mod bountystacks {
    use super::*;

    /// Create a bounty priced in dollars.
    ///
    /// The poster names a dollar amount (`usd_cents`) and the SOL/USD price they
    /// were quoted (`price_cents`, cents per SOL). The program derives the
    /// worker's SOL amount from those two numbers, so the on-chain receipt can
    /// never disagree with the dollar promise. The poster then escrows that
    /// amount plus a volatility cushion (`cushion_bps`), which is what makes the
    /// dollar promise survivable if SOL moves before the work is accepted.
    pub fn create_task(
        ctx: Context<CreateTask>,
        task_id: u64,
        requirements_hash: [u8; 32],
        reward_lamports: u64,
        usd_cents: u64,
        price_cents: u64,
        cushion_bps: u16,
        deadline: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(deadline > now, BountyError::DeadlineMustBeFuture);
        require!(usd_cents > 0, BountyError::InvalidAmount);
        require!(price_cents > 0, BountyError::InvalidPrice);
        require!(cushion_bps <= MAX_CUSHION_BPS, BountyError::CushionTooLarge);

        let worker_lamports = worker_lamports_for(usd_cents, price_cents)?;
        let minimum_escrow = escrow_for(worker_lamports, cushion_bps)?;

        require!(
            reward_lamports >= minimum_escrow,
            BountyError::EscrowBelowQuote
        );
        require!(
            reward_lamports >= MIN_REWARD_LAMPORTS,
            BountyError::RewardBelowMinimum
        );

        let cpi_accounts = Transfer {
            from: ctx.accounts.creator.to_account_info(),
            to: ctx.accounts.task.to_account_info(),
        };
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), cpi_accounts),
            reward_lamports,
        )?;

        let task = &mut ctx.accounts.task;
        task.creator = ctx.accounts.creator.key();
        task.task_id = task_id;
        task.requirements_hash = requirements_hash;
        task.reward_lamports = reward_lamports;
        task.worker_lamports = worker_lamports;
        task.usd_cents = usd_cents;
        task.price_cents = price_cents;
        task.cushion_bps = cushion_bps;
        task.deadline = deadline;
        task.submission_count = 0;
        task.status = TaskStatus::Open;
        task.bump = ctx.bumps.task;
        Ok(())
    }

    pub fn submit_solution(ctx: Context<SubmitSolution>, solution_hash: [u8; 32]) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            ctx.accounts.task.status == TaskStatus::Open,
            BountyError::TaskNotOpen
        );
        require!(
            now <= ctx.accounts.task.deadline,
            BountyError::SubmissionDeadlinePassed
        );
        require!(
            ctx.accounts.submitter.key() != ctx.accounts.task.creator,
            BountyError::CreatorCannotSubmit
        );

        let submission = &mut ctx.accounts.submission;
        submission.task = ctx.accounts.task.key();
        submission.submitter = ctx.accounts.submitter.key();
        submission.solution_hash = solution_hash;
        submission.submitted_at = now;
        submission.bump = ctx.bumps.submission;
        ctx.accounts.task.submission_count = ctx
            .accounts
            .task
            .submission_count
            .checked_add(1)
            .ok_or(BountyError::ArithmeticOverflow)?;
        Ok(())
    }

    /// Accept a submission and settle the dollar promise.
    ///
    /// `payout_lamports` is the worker's share, quoted from the live rate by the
    /// app. The program refuses anything below the floor the cushion was sized
    /// to cover, so a poster cannot accept work and then drain the escrow with a
    /// one-lamport payout. Whatever is left in escrow after the payout goes
    /// straight back to the poster: the cushion is a deposit, not a fee.
    pub fn accept_submission(ctx: Context<AcceptSubmission>, payout_lamports: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let task = &mut ctx.accounts.task;
        require!(
            task.creator == ctx.accounts.creator.key(),
            BountyError::Unauthorized
        );
        require!(task.status == TaskStatus::Open, BountyError::TaskNotOpen);
        require!(
            ctx.accounts.submission.task == task.key(),
            BountyError::SubmissionTaskMismatch
        );
        require!(
            ctx.accounts.submission.submitter == ctx.accounts.winner.key(),
            BountyError::WinnerMismatch
        );
        require!(task.submission_count > 0, BountyError::NoSubmissions);

        let floor = payout_floor(task.worker_lamports, task.cushion_bps)?;
        require!(payout_lamports >= floor, BountyError::PayoutBelowMinimum);

        let task_info = task.to_account_info();
        let winner_info = ctx.accounts.winner.to_account_info();
        let creator_info = ctx.accounts.creator.to_account_info();
        let rent_reserve = Rent::get()?.minimum_balance(task_info.data_len());
        let task_balance = task_info.lamports();
        let available = task_balance.saturating_sub(rent_reserve);

        require!(payout_lamports <= available, BountyError::PayoutAboveEscrow);

        let refund = available
            .checked_sub(payout_lamports)
            .ok_or(BountyError::ArithmeticOverflow)?;

        let winner_balance = winner_info.lamports();
        let creator_balance = creator_info.lamports();

        **task_info.try_borrow_mut_lamports()? = rent_reserve;
        **winner_info.try_borrow_mut_lamports()? = winner_balance
            .checked_add(payout_lamports)
            .ok_or(BountyError::ArithmeticOverflow)?;
        **creator_info.try_borrow_mut_lamports()? = creator_balance
            .checked_add(refund)
            .ok_or(BountyError::ArithmeticOverflow)?;

        task.status = TaskStatus::Completed;
        let record = &mut ctx.accounts.completion;
        record.task = task.key();
        record.creator = task.creator;
        record.winner = ctx.accounts.winner.key();
        record.reward_paid = payout_lamports;
        record.refunded = refund;
        record.usd_cents = task.usd_cents;
        record.price_cents = task.price_cents;
        record.cushion_bps = task.cushion_bps;
        record.accepted_at = now;
        record.requirements_hash = task.requirements_hash;
        record.bump = ctx.bumps.completion;
        Ok(())
    }

    pub fn refund_expired_task(ctx: Context<RefundExpiredTask>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let task = &mut ctx.accounts.task;
        require!(
            task.creator == ctx.accounts.creator.key(),
            BountyError::Unauthorized
        );
        require!(task.status == TaskStatus::Open, BountyError::TaskNotOpen);
        require!(now > task.deadline, BountyError::DeadlineNotPassed);
        // Never allow a creator to reclaim funds after contributors have submitted work.
        // Such tasks must remain escrowed for an explicit review/dispute resolution path.
        require!(task.submission_count == 0, BountyError::SubmissionsExist);

        let task_info = task.to_account_info();
        let creator_info = ctx.accounts.creator.to_account_info();
        let rent_reserve = Rent::get()?.minimum_balance(task_info.data_len());
        let refund = task_info.lamports().saturating_sub(rent_reserve);

        require!(
            refund >= task.reward_lamports,
            BountyError::EscrowInsufficient
        );

        let creator_balance = creator_info.lamports();
        **task_info.try_borrow_mut_lamports()? = rent_reserve;
        **creator_info.try_borrow_mut_lamports()? = creator_balance
            .checked_add(refund)
            .ok_or(BountyError::ArithmeticOverflow)?;

        task.status = TaskStatus::Refunded;
        Ok(())
    }
}

/// Convert a dollar amount into lamports at the quoted rate.
fn worker_lamports_for(usd_cents: u64, price_cents: u64) -> Result<u64> {
    usd_cents
        .checked_mul(LAMPORTS_PER_SOL)
        .ok_or(BountyError::ArithmeticOverflow.into())
        .map(|value| value / price_cents)
}

/// Total escrow a poster must lock: the worker's lamports plus the cushion.
fn escrow_for(worker_lamports: u64, cushion_bps: u16) -> Result<u64> {
    let scaled = worker_lamports
        .checked_mul(10_000u64 + cushion_bps as u64)
        .ok_or(BountyError::ArithmeticOverflow)?;

    // Round up so the escrow always covers the quote.
    Ok(scaled
        .checked_add(9_999)
        .ok_or(BountyError::ArithmeticOverflow)?
        / 10_000)
}

/// Lowest payout the program will settle, in lamports.
///
/// The cushion is sized for a move of `cushion_bps`. If the rate rose by that
/// much, the dollar amount would be worth this many lamports, so anything below
/// it is an underpayment rather than a price move.
fn payout_floor(worker_lamports: u64, cushion_bps: u16) -> Result<u64> {
    let scaled = worker_lamports
        .checked_mul(10_000)
        .ok_or(BountyError::ArithmeticOverflow)?;

    Ok(scaled / (10_000u64 + cushion_bps as u64))
}

#[derive(Accounts)]
#[instruction(task_id: u64)]
pub struct CreateTask<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Task::INIT_SPACE,
        seeds = [b"task", creator.key().as_ref(), &task_id.to_le_bytes()],
        bump
    )]
    pub task: Account<'info, Task>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitSolution<'info> {
    #[account(mut)]
    pub submitter: Signer<'info>,
    #[account(mut, seeds = [b"task", task.creator.as_ref(), &task.task_id.to_le_bytes()], bump = task.bump)]
    pub task: Account<'info, Task>,
    #[account(
        init,
        payer = submitter,
        space = 8 + Submission::INIT_SPACE,
        seeds = [b"submission", task.key().as_ref(), submitter.key().as_ref()],
        bump
    )]
    pub submission: Account<'info, Submission>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AcceptSubmission<'info> {
    #[account(mut, address = task.creator @ BountyError::Unauthorized)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"task", task.creator.as_ref(), &task.task_id.to_le_bytes()], bump = task.bump)]
    pub task: Account<'info, Task>,
    #[account(
        seeds = [b"submission", task.key().as_ref(), winner.key().as_ref()],
        bump = submission.bump,
        has_one = task,
        constraint = submission.submitter == winner.key() @ BountyError::WinnerMismatch
    )]
    pub submission: Account<'info, Submission>,
    /// CHECK: The winner is only a lamport recipient; the submission PDA binds this key.
    #[account(mut, address = submission.submitter)]
    pub winner: UncheckedAccount<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + CompletionRecord::INIT_SPACE,
        seeds = [b"completion", task.key().as_ref()],
        bump
    )]
    pub completion: Account<'info, CompletionRecord>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RefundExpiredTask<'info> {
    #[account(mut, address = task.creator @ BountyError::Unauthorized)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"task", task.creator.as_ref(), &task.task_id.to_le_bytes()], bump = task.bump)]
    pub task: Account<'info, Task>,
}

#[account]
#[derive(InitSpace)]
pub struct Task {
    pub creator: Pubkey,
    pub task_id: u64,
    pub requirements_hash: [u8; 32],
    /// Total locked in escrow: the worker's share plus the cushion.
    pub reward_lamports: u64,
    /// The worker's share at the quoted rate.
    pub worker_lamports: u64,
    /// The advertised dollar reward, in cents.
    pub usd_cents: u64,
    /// The SOL/USD rate the reward was quoted at, in cents per SOL.
    pub price_cents: u64,
    /// Volatility cushion locked on top, in basis points.
    pub cushion_bps: u16,
    pub deadline: i64,
    pub submission_count: u32,
    pub status: TaskStatus,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Submission {
    pub task: Pubkey,
    pub submitter: Pubkey,
    pub solution_hash: [u8; 32],
    pub submitted_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CompletionRecord {
    pub task: Pubkey,
    pub creator: Pubkey,
    pub winner: Pubkey,
    /// What the worker received.
    pub reward_paid: u64,
    /// The unused cushion returned to the poster.
    pub refunded: u64,
    /// The dollar reward the poster promised, in cents.
    pub usd_cents: u64,
    /// The rate the reward was quoted at, in cents per SOL.
    pub price_cents: u64,
    /// The cushion that was locked, in basis points.
    pub cushion_bps: u16,
    pub accepted_at: i64,
    pub requirements_hash: [u8; 32],
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum TaskStatus {
    Open,
    Completed,
    Refunded,
}

#[error_code]
pub enum BountyError {
    #[msg("The deadline must be in the future.")]
    DeadlineMustBeFuture,
    #[msg("The reward is below the configured minimum.")]
    RewardBelowMinimum,
    #[msg("This task is not open.")]
    TaskNotOpen,
    #[msg("The submission deadline has passed.")]
    SubmissionDeadlinePassed,
    #[msg("The task creator cannot submit to their own task.")]
    CreatorCannotSubmit,
    #[msg("Only the task creator may perform this action.")]
    Unauthorized,
    #[msg("The submission does not belong to this task.")]
    SubmissionTaskMismatch,
    #[msg("The selected winner does not match the submission.")]
    WinnerMismatch,
    #[msg("There are no submissions for this task.")]
    NoSubmissions,
    #[msg("The task deadline has not passed.")]
    DeadlineNotPassed,
    #[msg("Contributors have submitted work; escrow cannot be refunded through the expiry path.")]
    SubmissionsExist,
    #[msg("Escrow does not contain the expected reward and rent reserve.")]
    EscrowInsufficient,
    #[msg("Arithmetic overflow.")]
    ArithmeticOverflow,
    #[msg("The dollar amount must be greater than zero.")]
    InvalidAmount,
    #[msg("The SOL price must be greater than zero.")]
    InvalidPrice,
    #[msg("The volatility cushion is larger than the program allows.")]
    CushionTooLarge,
    #[msg("Escrow is smaller than the quoted reward plus cushion.")]
    EscrowBelowQuote,
    #[msg("The payout is below the floor the cushion protects.")]
    PayoutBelowMinimum,
    #[msg("The payout is larger than the escrowed balance.")]
    PayoutAboveEscrow,
}
