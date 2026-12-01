# Phase 0.5 security hardening

These scripts live outside `supabase/migrations/` on purpose so `supabase db push` never applies them by accident.
**None of them has been run on production.** They were rehearsed on the separate `estatecfo-rehearsal` project.

## Production run order (only after explicit approval)

1. Confirm a fresh backup exists and the Supabase top bar says `realestateerp`.
2. `01_production_preflight.sql` (read-only). Expect workspaces=1, connectors=7, records=0, memberships=0, auth_users=0 and `must_be_zero_legacy_memberships_not_migrated` = 0.
3. `02_privileges.sql`
4. `03_functions_and_policies.sql`
5. Re-check Data API settings: exposed schemas stay `public` and `graphql_public`; "Automatically expose new tables" stays OFF.
6. Smoke test the deployed app.

Rollback: `04_rollback.sql` (reopens the known holes; data is untouched).

## Rehearsal result (estatecfo-rehearsal)

- anon: denied on every table read/write and every function.
- Rows with no workspace: unreadable and not insertable.
- Cross-workspace read, insert, update, delete and RPC overwrite: denied.
- Viewers are read-only; owner and accountant can write in their workspace only.
- Users cannot write `public.user_workspaces`.
- Invoice, credit note, payment, journal and bank reconciliation RPCs work for writers; unbalanced journals are rejected.

## Open items (not changed by these scripts)

- `handle_new_user()` + trigger `on_auth_user_created` (`supabase/migrations/004_seed_workspaces.sql`) makes every new
  signup an owner of `meridian-ventures` in `public.user_workspaces`. After this hardening that table no longer grants access,
  so new users get none until added to `estatecfo.user_workspaces`. Decide the signup/invite model before opening signups.
- `estatecfo_records` primary key is `(store_name, id)` with no workspace, so two workspaces cannot reuse an id.
- `next_sequence` numbers from the digits of `data->>'id'`, not from the invoice number.
- `db/migrations/006_ros_anon_read.sql` adds anonymous read policies on `ros`; that schema is currently not exposed.
- `src/integrations/service/supabaseAdapter.ts` calls `.schema("ar")`, which is not an exposed schema.
- `public.user_workspaces` is legacy and should be retired in a later dedicated migration.
- Rotate the production and rehearsal database passwords.
