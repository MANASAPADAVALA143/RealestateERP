# Phase 0.5 security hardening

These scripts live outside `supabase/migrations/` on purpose so `supabase db push` never applies them by accident.
**None of them has been run on production.** They were rehearsed on the separate `estatecfo-rehearsal` project.

## Production run order (PRODUCTION IS ON HOLD; each step needs separate approval)

Preflight on production was run 2026-12-01: workspaces=1, connectors=7, records=0, memberships=0, auth_users=0,
no `on_auth_user_created` trigger.

1. Confirm the 2026-11-30 backup is restorable and the Supabase top bar says `realestateerp`.
2. `01_production_preflight.sql` (read-only), re-run immediately before changing anything.
3. Approve and run `02_privileges.sql` alone. Checkpoint: verify grants, verify app login and workspace access.
4. Approve and run `03_functions_and_policies.sql` alone. Checkpoint: smoke tests (login, save, invoice, workspace access).
5. Approve and run `05_invite_only_membership.sql` and `06_provision_member.sql` (swap the rehearsal guard for the production guard first),
   then provision the first owner with `estatecfo.provision_member(...)`.
   Run `07_membership_audit.sql` before any membership is granted, so the first grant is logged.
6. In Supabase Auth, turn off public signups and use administrator invitations. Re-check Data API settings: exposed schemas stay
   `public` and `graphql_public`; "Automatically expose new tables" stays OFF.
7. Record smoke test evidence.

Rollback: `04_rollback.sql` (reopens the known holes; data is untouched).

## Invite-only policy (decision D2)

- New users receive no workspace access and are never auto-assigned to `meridian-ventures`.
- Membership is granted only through `estatecfo.provision_member()` / removed through `estatecfo.revoke_member()`,
  executable by `service_role` or the SQL Editor only, never from the browser. No service-role key belongs in frontend code.
- Authenticated users cannot write `estatecfo.user_workspaces` directly (`05`).
- Membership grants, role changes and revocations are written to the existing `estatecfo.audit_log` by `07_membership_audit.sql`,
  which also makes `audit_log` append-only. Deployed `audit_log` columns were verified on rehearsal (2026-12-01); no triggers existed on it.

## Rehearsal result (estatecfo-rehearsal)

- anon: denied on every table read/write and every function.
- Rows with no workspace: unreadable and not insertable.
- Cross-workspace read, insert, update, delete and RPC overwrite: denied.
- Viewers are read-only; owner and accountant can write in their workspace only.
- Users cannot write `public.user_workspaces`.
- Invoice, credit note, payment, journal and bank reconciliation RPCs work for writers; unbalanced journals are rejected.

## Acceptance

See `ACCEPTANCE_REPORT.md` (VERIFIED / CODE-REVIEWED / OUTSTANDING). Lifecycle harness: `08_lifecycle_tests.sql` (rehearsal only; requires scripts 05–07 applied).

## Open items (not changed by these scripts)

- Policy `uw_insert` on `estatecfo.user_workspaces` lets any workspace admin insert any role (including owner). Not reachable today
  (schema not exposed, direct writes revoked in `05`), but tighten it before ever exposing `estatecfo`.
- `estatecfo_records` primary key is `(store_name, id)` with no workspace, so two workspaces cannot reuse an id.
- `next_sequence` numbers from the digits of `data->>'id'`, not from the invoice number.
- `db/migrations/006_ros_anon_read.sql` adds anonymous read policies on `ros`; that schema is currently not exposed.
- `src/integrations/service/supabaseAdapter.ts` calls `.schema("ar")`, which is not an exposed schema.
- `public.user_workspaces` is legacy and should be retired in a later dedicated migration.
- Rotate the production and rehearsal database passwords.
