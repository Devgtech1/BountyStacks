use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

declare_id!("AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH");

/// Smallest escrow the program will accept, in lamports. This is a spam guard,
/// not a dollar check; the dollar amount is what the poster actually promises.
pub const MIN_REWARD_LAMPORTS: u64 = 50_000_000;

#[program]
pub mod bountystacks {
    use super::*;

    /// Create a bounty and lock its reward in escrow.
    ///
    /// `bounty_id` is chosen by the app (it only has to be unique per poster),
    /// `reward` is the full amount the winner will receive in lamports, and
    /// `deadline` is when the poster may reclaim an unclaimed escrow.
    pub fn create_bounty(
        ctx: Context<CreateBounty>,
        bounty_id: u64,
        reward: u64,
        deadline: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;

        require!(deadline > now, BountyError::DeadlineMustBeFuture);
        require!(reward >= MIN_REWARD_LAMPORTS, BountyError::RewardBelowMinimum);

        let cpi_accounts = Transfer {
            from: ctx.accounts.creator.to_account_info(),
            to: ctx.accounts.bounty.to_account_info(),
        };
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), cpi_accounts),
            reward,
        )?;

        let bounty = &mut ctx.accounts.bounty;
        bounty.creator = ctx.accounts.creator.key();
        bounty.bounty_id = bounty_id;
        // The dollar quote, requirements hash and volatility buffer live in the
        // app database. They are intentionally not trusted on-chain: the escrow
        // is the promise, and the app verifies the quote against Coingecko when
        // the bounty is posted and shown.
        bounty.requirements_hash = [0u8; 32];
        bounty.reward_lamports = reward;
        bounty.worker_lamports = reward;
        bounty.usd_cents = 0;
        bounty.price_cents = 0;
        bounty.cushion_bps = 0;
        bounty.deadline = deadline;
        bounty.submission_count = 0;
        bounty.status = TaskStatus::Open;
        bounty.bump = ctx.bumps.bounty;
        Ok(())
    }

    /// Record a private submission's commitment hash on-chain.
    ///
    /// The content itself stays encrypted in the app; only this SHA-256 hash is
    /// public, so a contributor can prove what they delivered without revealing
    /// it to anyone but the poster.
    pub fn submit_solution(ctx: Context<SubmitSolution>, solution_hash: [u8; 32]) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            ctx.accounts.bounty.status == TaskStatus::Open,
            BountyError::TaskNotOpen
        );
        require!(
            now <= ctx.accounts.bounty.deadline,
            BountyError::SubmissionDeadlinePassed
        );
        require!(
            ctx.accounts.submitter.key() != ctx.accounts.bounty.creator,
            BountyError::CreatorCannotSubmit
        );

        let submission = &mut ctx.accounts.submission;
        submission.task = ctx.accounts.bounty.key();
        submission.submitter = ctx.accounts.submitter.key();
        submission.solution_hash = solution_hash;
        submission.submitted_at = now;
        submission.bump = ctx.bumps.submission;
        ctx.accounts.bounty.submission_count = ctx
            .accounts
            .bounty
            .submission_count
            .checked_add(1)
            .ok_or(BountyError::ArithmeticOverflow)?;
        Ok(())
    }

    /// Pick one winner and pay them the full escrow.
    ///
    /// Only the poster can call this, only for a bounty that is still open, and
    /// only for a wallet that actually submitted work. The status flips to
    /// `Completed` and a completion record is written, so the escrow can never
    /// be released twice.
    pub fn select_winner(ctx: Context<SelectWinner>, winner_pubkey: Pubkey) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let bounty = &mut ctx.accounts.bounty;

        require!(
            bounty.creator == ctx.accounts.creator.key(),
            BountyError::Unauthorized
        );
        require!(bounty.status == TaskStatus::Open, BountyError::TaskNotOpen);
        require!(bounty.submission_count > 0, BountyError::NoSubmissions);
        require!(
            ctx.accounts.submission.task == bounty.key(),
            BountyError::SubmissionTaskMismatch
        );
        require!(
            ctx.accounts.submission.submitter == winner_pubkey,
            BountyError::WinnerMismatch
        );
        require!(
            winner_pubkey != bounty.creator,
            BountyError::CreatorCannotWin
        );

        let bounty_info = bounty.to_account_info();
        let winner_info = ctx.accounts.winner.to_account_info();
        let rent_reserve = Rent::get()?.minimum_balance(bounty_info.data_len());
        let payout = bounty_info
            .lamports()
            .checked_sub(rent_reserve)
            .ok_or(BountyError::EscrowInsufficient)?;

        require!(
            payout >= bounty.reward_lamports,
            BountyError::EscrowInsufficient
        );

        let winner_balance = winner_info.lamports();
        **bounty_info.try_borrow_mut_lamports()? = rent_reserve;
        **winner_info.try_borrow_mut_lamports()? = winner_balance
            .checked_add(payout)
            .ok_or(BountyError::ArithmeticOverflow)?;

        bounty.status = TaskStatus::Completed;
        bounty.worker_lamports = payout;

        let record = &mut ctx.accounts.completion;
        record.task = bounty.key();
        record.creator = bounty.creator;
        record.winner = winner_pubkey;
        record.reward_paid = payout;
        record.refunded = 0;
        record.usd_cents = bounty.usd_cents;
        record.price_cents = bounty.price_cents;
        record.cushion_bps = bounty.cushion_bps;
        record.accepted_at = now;
        record.requirements_hash = bounty.requirements_hash;
        record.bump = ctx.bumps.completion;
        Ok(())
    }

    /// Reclaim an expired bounty that nobody was paid for.
    ///
    /// Only the poster can call this, only after the deadline, and only while
    /// the bounty is still open. Any submission blocks the refund: the escrow
    /// must stay available for the work that was delivered.
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let bounty = &mut ctx.accounts.bounty;

        require!(
            bounty.creator == ctx.accounts.creator.key(),
            BountyError::Unauthorized
        );
        require!(bounty.status == TaskStatus::Open, BountyError::TaskNotOpen);
        require!(now > bounty.deadline, BountyError::DeadlineNotPassed);
        require!(
            bounty.submission_count == 0,
            BountyError::SubmissionsExist
        );

        let bounty_info = bounty.to_account_info();
        let creator_info = ctx.accounts.creator.to_account_info();
        let rent_reserve = Rent::get()?.minimum_balance(bounty_info.data_len());
        let refund = bounty_info
            .lamports()
            .checked_sub(rent_reserve)
            .ok_or(BountyError::EscrowInsufficient)?;

        require!(
            refund >= bounty.reward_lamports,
            BountyError::EscrowInsufficient
        );

        let creator_balance = creator_info.lamports();
        **bounty_info.try_borrow_mut_lamports()? = rent_reserve;
        **creator_info.try_borrow_mut_lamports()? = creator_balance
            .checked_add(refund)
            .ok_or(BountyError::ArithmeticOverflow)?;

        bounty.status = TaskStatus::Refunded;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(bounty_id: u64)]
pub struct CreateBounty<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Task::INIT_SPACE,
        seeds = [b"task", creator.key().as_ref(), &bounty_id.to_le_bytes()],
        bump
    )]
    pub bounty: Account<'info, Task>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitSolution<'info> {
    #[account(mut)]
    pub submitter: Signer<'info>,
    #[account(mut, seeds = [b"task", bounty.creator.as_ref(), &bounty.bounty_id.to_le_bytes()], bump = bounty.bump)]
    pub bounty: Account<'info, Task>,
    #[account(
        init,
        payer = submitter,
        space = 8 + Submission::INIT_SPACE,
        seeds = [b"submission", bounty.key().as_ref(), submitter.key().as_ref()],
        bump
    )]
    pub submission: Account<'info, Submission>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(winner_pubkey: Pubkey)]
pub struct SelectWinner<'info> {
    #[account(mut, address = bounty.creator @ BountyError::Unauthorized)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"task", bounty.creator.as_ref(), &bounty.bounty_id.to_le_bytes()], bump = bounty.bump)]
    pub bounty: Account<'info, Task>,
    #[account(
        seeds = [b"submission", bounty.key().as_ref(), winner_pubkey.as_ref()],
        bump = submission.bump,
        constraint = submission.submitter == winner_pubkey @ BountyError::WinnerMismatch
    )]
    pub submission: Account<'info, Submission>,
    /// CHECK: The winner only receives lamports; the submission PDA binds this key.
    #[account(mut, address = winner_pubkey)]
    pub winner: UncheckedAccount<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + CompletionRecord::INIT_SPACE,
        seeds = [b"completion", bounty.key().as_ref()],
        bump
    )]
    pub completion: Account<'info, CompletionRecord>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Refund<'info> {
    #[account(mut, address = bounty.creator @ BountyError::Unauthorized)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"task", bounty.creator.as_ref(), &bounty.bounty_id.to_le_bytes()], bump = bounty.bump)]
    pub bounty: Account<'info, Task>,
}

#[account]
#[derive(InitSpace)]
pub struct Task {
    pub creator: Pubkey,
    pub bounty_id: u64,
    /// SHA-256 of the published requirements. Zero for bounties created through
    /// the simple escrow entrypoint.
    pub requirements_hash: [u8; 32],
    /// Total locked in escrow. Paid to the winner in full.
    pub reward_lamports: u64,
    /// The winner's share. Equals `reward_lamports` for simple escrows.
    pub worker_lamports: u64,
    /// Dollar reward, in cents, when the bounty was posted with a dollar quote.
    pub usd_cents: u64,
    /// The SOL/USD rate used for that quote, in cents per SOL.
    pub price_cents: u64,
    /// Volatility buffer that was added on top, in basis points.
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
    /// What the winner received.
    pub reward_paid: u64,
    /// Always zero for a full-payout escrow.
    pub refunded: u64,
    /// The dollar reward the poster promised, in cents.
    pub usd_cents: u64,
    /// The rate the reward was quoted at, in cents per SOL.
    pub price_cents: u64,
    /// The buffer that was included, in basis points.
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
    #[msg("This bounty is not open.")]
    TaskNotOpen,
    #[msg("The submission deadline has passed.")]
    SubmissionDeadlinePassed,
    #[msg("The bounty creator cannot submit to their own bounty.")]
    CreatorCannotSubmit,
    #[msg("The bounty creator cannot be the winner.")]
    CreatorCannotWin,
    #[msg("Only the bounty creator may perform this action.")]
    Unauthorized,
    #[msg("The submission does not belong to this bounty.")]
    SubmissionTaskMismatch,
    #[msg("The selected winner does not match the submission.")]
    WinnerMismatch,
    #[msg("There are no submissions for this bounty.")]
    NoSubmissions,
    #[msg("The bounty deadline has not passed.")]
    DeadlineNotPassed,
    #[msg("Contributors have submitted work; escrow cannot be refunded through the expiry path.")]
    SubmissionsExist,
    #[msg("Escrow does not contain the expected reward and rent reserve.")]
    EscrowInsufficient,
    #[msg("Arithmetic overflow.")]
    ArithmeticOverflow,
}
