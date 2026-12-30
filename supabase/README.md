# Supabase

This directory holds only what the Supabase CLI needs:

- `config.jsonc` configures the local stack started by `npm run db:start`,
  and says which access each Edge Function is deployed with. The CLI's own
  migrations and seed are turned off.
- `functions/` contains the Edge Functions. `npm run functions:serve` serves
  them locally with secrets from `functions/.env` (copy `functions/.env.example`).
  GitHub Actions deploys them to `myco-dev` and `myco-prod`.

Migrations live in [`db/migrations/`](../db/migrations/) and are applied by
`scripts/db/migrate.mjs`, not by the Supabase CLI. They use only the part of
Supabase listed in [`tests/support/supabase-stand-in.sql`](../tests/support/supabase-stand-in.sql).
See [docs/deployment.md](../docs/deployment.md).
