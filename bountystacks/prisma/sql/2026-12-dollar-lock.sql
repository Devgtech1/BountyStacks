-- Dollar Lock: add the quote and refund columns to an existing database.
--
-- `prisma db push` creates these automatically on a fresh database. Use this
-- file only when you cannot reach the database with Prisma (for example a
-- hosted Supabase project whose connection string lives in the Vercel
-- dashboard). It is idempotent: running it on an already migrated database is
-- a no-op.
--
-- Paste it into the Supabase dashboard → SQL editor → Run, or:
--   psql "$DATABASE_URL" -f prisma/sql/2026-12-dollar-lock.sql

ALTER TABLE "Bounty"
  ADD COLUMN IF NOT EXISTS "workerLamports" BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "usdCents"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "priceCents"     INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "cushionBps"     INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Completion"
  ADD COLUMN IF NOT EXISTS "refundedLamports"  BIGINT  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "usdCents"          INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "priceCents"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "payoutPriceCents"  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "cushionBps"        INTEGER NOT NULL DEFAULT 0;

-- Sanity check: both queries should return the new columns.
--   SELECT column_name FROM information_schema.columns
--    WHERE table_name = 'Bounty' AND column_name IN
--          ('usdCents', 'priceCents', 'cushionBps', 'workerLamports');
--   SELECT column_name FROM information_schema.columns
--    WHERE table_name = 'Completion' AND column_name IN
--          ('refundedLamports', 'usdCents', 'priceCents', 'payoutPriceCents', 'cushionBps');
