# Deployment guide (devnet)

This is the exact procedure used to build, deploy and verify BountyStacks.

## Program deployment record

| Item | Value |
| --- | --- |
| Cluster | Solana devnet |
| Program ID | `AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH` |
| Program data account | `5SZ2r6XjEcPmtPY7KS4GR9jHrk4L4T5zqTkYbUutBVuC` |
| Upgrade authority | `fDU4KBfU3LSwnGTfTMsZXRp673J7E5RVPz1nQb9WEsf` |
| Deploy signature | `5DxzTsJ7UF6Jr3jsQ8Zg7XX2KonZAzszEVQWry7Dt9afBsY9ayzuNoYaxNQ9pJTxNhrYhwr2JTMHXJjxpcXNyvsv` |
| Deploy slot | `532385313` |
| Artifact | SBPF v3, 234,520 bytes, `e_flags = 3` |
| Explorer | https://explorer.solana.com/address/AyTttQPFM1zaidAF3zMjSAgegrgScLVgr1azxfAoqFgH?cluster=devnet |

The upgrade authority keypair lives **outside** the repository. Back it up
securely; without it the program cannot be upgraded.

## Web deployment record

| Item | Value |
| --- | --- |
| Live site | https://bountystacks.vercel.app |
| Vercel project | `gtech-innovation/bountystacks` (connected to the GitHub repo) |
| Database | Supabase PostgreSQL 17, session pooler, `eu-west-1` |
| Health check | `GET /api/health` → `{"ok":true,"database":"connected","network":"devnet"}` |
| Live flow | verified on commit `7d368ef`: post → submit → accept → payout → verify receipt |
| Coingecko key | optional server-side header; the public tier also returns live data |

Vercel environment variables (Production, Preview, Development):
`DATABASE_URL`, `SESSION_SECRET`, `SUBMISSION_ENCRYPTION_KEY`,
`ADMIN_WALLET_ADDRESSES`, `NEXT_PUBLIC_SOLANA_CLUSTER`,
`NEXT_PUBLIC_SOLANA_RPC_URL`, `APP_URL`. The deployed program address is the
default in `src/lib/solana/program.ts`, so no program-id variable is required in
production; `NEXT_PUBLIC_PROGRAM_ID_OVERRIDE` exists only to point a local build
elsewhere.

## 1. Toolchain

Install on Linux or WSL2 (Windows does not have the Solana SBF toolchain):

```bash
sh -c "$(curl -sSfL https://release.anza.xyz/v4.4.2/install)"  # Solana CLI 4.4.2
cargo install --git https://github.com/coral-xyz/anchor --tag v0.31.1 anchor-cli --locked
rustup toolchain install 1.86.0   # host toolchain for Anchor itself
```

## 2. Build

For `anchor test` against a local validator, the normal host build is enough:

```bash
cd bountystacks
anchor keys sync          # writes the generated program id into lib.rs
anchor build              # -> target/deploy/bountystacks.so + target/idl/bountystacks.json
```

### Devnet needs SBPF v3

Devnet runs Agave 4.5, which refuses to deploy **SBPF v0** programs with:

```
Detected sbpf_version required by the executable which are not enabled
```

The ELF header's `e_flags` field carries the required version as a plain
number — `0`=v0, `1`=v1, `2`=v2, `3`=v3, `4`=v4 — and anything else is
rejected as `SBPF reserved`. Solana CLI 2.1.0 cannot express v3: its `--arch`
flag only knows `sbfv1`/`sbfv2` and writes a legacy `0x20` bit flag, which
modern loaders treat as reserved. Build with CLI 4.4.2 or newer instead:

```bash
cargo-build-sbf --arch v3 --sbf-out-dir target/deploy
```

That uses platform-tools **v1.57** (Rust 1.95) and produces an ELF with
`e_flags = 3`. Verify before deploying:

```bash
python3 -c "import struct,sys;print(struct.unpack_from('<I',open(sys.argv[1],'rb').read(),48)[0])" \
  target/deploy/bountystacks.so   # must print 3
```

Note that `solana program deploy` validates the ELF locally, so an old CLI will
reject a v3 build before it ever reaches the cluster.

### MSRV pins

`Cargo.lock` is pinned to a Rust 1.75-compatible set (`borsh 1.5.7`,
`solana-program 2.0.25`, `anchor-lang 0.31.1`, lock file `version = 3`). The v1.57
toolchain builds that set unchanged, so the pins are harmless — leave them
alone unless you deliberately re-test a dependency bump.

The checked-in lock still lists the `wasm-bindgen`/`web-sys` family at MSRV
1.77. They are target-specific dependencies that are never built for SBF, so
they do not affect the build.

## 3. Deploy

```bash
solana config set --url https://api.devnet.solana.com
solana balance                 # a fresh deploy needs ~0.62 SOL for program rent
solana program deploy target/deploy/bountystacks.so \
  --program-id target/deploy/bountystacks-keypair.json \
  --upgrade-authority .devnet/creator.json \
  --max-sign-attempts 100
```

A fresh deploy of a ~235 KB program costs about **0.61 SOL** of rent plus
transaction fees. An upgrade behaves the same way: the CLI writes a buffer in
chunks, then folds it into the program data account, so budget roughly the same
amount again.

**Never `solana program close` a program whose address you still need.** The
loader deletes the program data account, and `solana program deploy` then
refuses the address with `Program <id> has been closed, use a new Program Id`.
Any bounty accounts owned by it become permanently unpayable. To recover rent
from a *buffer* only, use:

```bash
solana program close --buffers --authority .devnet/creator.json \
  -k .devnet/creator.json --recipient .devnet/creator.json
```

If the new `.so` is larger than the program data account, extend it first:

```bash
solana program extend <PROGRAM_ID> 20480 -k .devnet/creator.json
```

Devnet SOL must come from https://faucet.solana.com (GitHub sign-in); the
JSON-RPC faucet is rate-limited and often closed. 2 SOL covers the rent and a
few upgrades.

`anchor keys sync` rewrites the `[programs.devnet]` entry in `Anchor.toml` but
can leave `[programs.localnet]` at the old id. If `anchor test` then fails with
`DeclaredProgramIdMismatch`, set the localnet entry to the new keypair's pubkey
by hand (`solana-keygen pubkey target/deploy/bountystacks-keypair.json`).

## 4. Database (Supabase)

1. Create a project at https://supabase.com (free tier).
2. Project Settings → Database → Connection string → **Session pooler** URI.
3. Replace `[YOUR-PASSWORD]` with the database password.
4. Apply the schema from your machine:

```bash
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
npx prisma db push
```

Prisma needs the direct/session connection for migrations; the app itself can
use the same URL.

If you cannot reach the database with Prisma (for example the connection string
only exists in the Vercel dashboard), the Dollar Lock columns can be added by
hand:

```bash
psql "$DATABASE_URL" -f prisma/sql/2026-12-dollar-lock.sql
```

or paste `prisma/sql/2026-12-dollar-lock.sql` into the Supabase SQL editor. Both
statements use `ADD COLUMN IF NOT EXISTS`, so running them twice is harmless.

## 5. Web app (Vercel)

```bash
npx vercel login          # browser device flow
npx vercel link           # link to the Devgtech1/BountyStacks project
npx vercel env add DATABASE_URL production
npx vercel env add SESSION_SECRET production
npx vercel env add SUBMISSION_ENCRYPTION_KEY production
npx vercel env add ADMIN_WALLET_ADDRESSES production
npx vercel env add NEXT_PUBLIC_SOLANA_CLUSTER production
npx vercel env add NEXT_PUBLIC_SOLANA_RPC_URL production
npx vercel env add APP_URL production
npx vercel --prod
```

`NEXT_PUBLIC_*` values are baked in at build time, so set them before the
production build.

## 6. Verify

```bash
npx tsx scripts/e2e.ts     # create -> submit -> accept -> verify on devnet
```

The smoke test signs in with both wallets (real signature auth), then runs the
whole flow. Point it at the deployed app with:

```bash
APP_URL=https://bountystacks.vercel.app npx tsx scripts/e2e.ts
```

To leave an open bounty visible on the marketplace, seed one:

```bash
APP_URL=https://bountystacks.vercel.app npx tsx scripts/seed-demo.ts
```

The smoke test needs the web server running, a funded creator keypair at
`.devnet/creator.json` (or `CREATOR_KEYPAIR=/path/to/keypair.json`) and the
program id in `.env`.
