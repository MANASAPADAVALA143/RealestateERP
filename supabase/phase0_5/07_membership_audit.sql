-- Phase 0.5 - 07 membership audit. REHEARSAL ONLY until separately approved for production.
-- Writes every membership grant, role change and revocation on estatecfo.user_workspaces to estatecfo.audit_log
-- (deployed columns: id, workspace_id, tenant_id, at, by, action, target, detail).
-- Also makes estatecfo.audit_log append-only (no UPDATE or DELETE from any role, including service_role).
-- Run after 05 and 06.

begin;

do $$
begin
  if to_regclass('public.rehearsal_marker') is null then
    raise exception 'NOT THE REHEARSAL PROJECT - aborting';
  end if;
end $$;

create or replace function estatecfo.audit_membership_change()
returns trigger language plpgsql security definer
set search_path to 'estatecfo','public','pg_temp' as $fn$
declare
  v_actor text := coalesce(auth.uid()::text, current_user);
begin
  if tg_op = 'INSERT' then
    insert into estatecfo.audit_log (id, workspace_id, tenant_id, by, action, target, detail)
    values (gen_random_uuid()::text, new.workspace_id, null, v_actor,
            'membership.grant', new.user_id::text, 'role=' || new.role);
    return new;
  elsif tg_op = 'UPDATE' then
    if old.role is distinct from new.role then
      insert into estatecfo.audit_log (id, workspace_id, tenant_id, by, action, target, detail)
      values (gen_random_uuid()::text, new.workspace_id, null, v_actor,
              'membership.role_change', new.user_id::text, 'role ' || old.role || ' -> ' || new.role);
    end if;
    return new;
  else
    insert into estatecfo.audit_log (id, workspace_id, tenant_id, by, action, target, detail)
    values (gen_random_uuid()::text, old.workspace_id, null, v_actor,
            'membership.revoke', old.user_id::text, 'role=' || old.role);
    return old;
  end if;
end $fn$;

drop trigger if exists trg_audit_membership on estatecfo.user_workspaces;
create trigger trg_audit_membership
  after insert or update or delete on estatecfo.user_workspaces
  for each row execute function estatecfo.audit_membership_change();

create or replace function estatecfo.forbid_audit_change()
returns trigger language plpgsql
set search_path to 'estatecfo','pg_temp' as $fn$
begin
  raise exception 'estatecfo.audit_log is append-only' using errcode = '42501';
end $fn$;

drop trigger if exists audit_log_append_only on estatecfo.audit_log;
create trigger audit_log_append_only
  before update or delete on estatecfo.audit_log
  for each row execute function estatecfo.forbid_audit_change();

revoke execute on function estatecfo.audit_membership_change() from public, anon, authenticated;
revoke execute on function estatecfo.forbid_audit_change()     from public, anon, authenticated;

commit;
