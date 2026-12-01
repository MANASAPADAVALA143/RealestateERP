-- Phase 0.5 - 01 production preflight. READ-ONLY. Run in the PRODUCTION project (realestateerp).
-- Expected baseline: workspaces=1, connectors=7, records=0, memberships=0, auth_users=0.
-- Do not continue if any "must_be_*" check is not satisfied.

select
  (to_regclass('public.rehearsal_marker') is null)                         as must_be_true_not_rehearsal,
  (select count(*) from estatecfo.workspaces)                              as workspaces,
  (select count(*) from estatecfo.connectors)                              as connectors,
  (select count(*) from public.estatecfo_records)                          as records,
  (select count(*) from public.user_workspaces)                            as public_memberships,
  (select count(*) from estatecfo.user_workspaces)                         as estatecfo_memberships,
  (select count(*) from auth.users)                                        as auth_users;

-- Memberships present in the legacy table but missing from estatecfo.user_workspaces.
-- Must be 0 before switching is_workspace_member to estatecfo.user_workspaces, otherwise those users lose access.
select count(*) as must_be_zero_legacy_memberships_not_migrated
from public.user_workspaces pw
where not exists (
  select 1 from estatecfo.user_workspaces ew
  where ew.user_id = pw.user_id and ew.workspace_id = pw.workspace_id
);

-- Signup trigger: if present, every new auth user is made OWNER of meridian-ventures.
select tgname, pg_get_triggerdef(oid) as def
from pg_trigger
where tgrelid = 'auth.users'::regclass and not tgisinternal;
