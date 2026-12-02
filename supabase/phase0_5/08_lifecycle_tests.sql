-- Phase 0.5 - 08 lifecycle tests. REHEARSAL ONLY.
-- Run AFTER 05, 06, 07. Uses existing rehearsal users:
--   test-accountant@example.com  d14af46d-0943-4a62-9c50-d18b190fb1f5
--   (already member of meridian-ventures as accountant — we temporarily revoke and re-provision on rehearsal-ws-2)
-- Intentional RAISE at the end prints the report; transaction rolls back? NO — provision/revoke and audit rows
-- commit unless wrapped. This script uses a single DO block that rolls back membership changes on rehearsal-ws-2
-- but leaves audit rows if 07 is append-only (deletes will fail). Prefer reading the report then cleaning
-- membership rows with revoke_member if needed.
--
-- JWT-after-revoke: after revoke_member, same JWT claims must see 0 rows and DENIED RPCs.

begin;
do $$ begin
  if to_regclass('public.rehearsal_marker') is null then
    raise exception 'NOT THE REHEARSAL PROJECT - aborting';
  end if;
end $$;

-- Ensure helpers exist
create schema if not exists rt_test;
create or replace function rt_test.cnt(q text) returns text language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || q || ') s' into n;
  return coalesce(n::text, 'NULL-COUNT');
exception when others then
  return 'DENIED ' || coalesce(sqlstate, '?');
end $$;
create or replace function rt_test.try(q text) returns text language plpgsql as $$
declare r text; n bigint;
begin
  begin
    execute q;
    get diagnostics n = row_count;
    r := 'OK rows=' || coalesce(n::text, '?');
    raise exception 'undo' using errcode = 'RT001';
  exception
    when sqlstate 'RT001' then null;
    when others then r := 'DENIED ' || coalesce(sqlstate, '?') || ' ' || coalesce(sqlerrm, '');
  end;
  return coalesce(r, 'NO-RESULT');
end $$;

do $$
declare
  rep text := '';
  n bigint;
  uid uuid := 'd14af46d-0943-4a62-9c50-d18b190fb1f5';
begin
  -- L1: authenticated cannot call provision_member
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  rep := concat(rep, 'L1 auth call provision_member: ',
    rt_test.try($q$select estatecfo.provision_member('test-viewer@example.com','rehearsal-ws-2','viewer')$q$), E'\n');
  execute 'set local role none';

  -- L2: admin provision (as postgres / SQL editor)
  begin
    perform estatecfo.provision_member('test-accountant@example.com', 'rehearsal-ws-2', 'accountant');
    rep := concat(rep, 'L2 provision accountant on ws2: OK', E'\n');
  exception when others then
    rep := concat(rep, 'L2 provision accountant on ws2: DENIED ', sqlstate, ' ', sqlerrm, E'\n');
  end;

  -- L3: provisioned user can write on ws2
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  rep := concat(rep, 'L3 accountant upsert ws2: ',
    rt_test.try($q$select public.upsert_record('ar_invoices','rt-life-1','rehearsal-ws-2','{"amount":1}'::jsonb)$q$), E'\n');
  execute 'set local role none';

  -- L4: revoke
  begin
    perform estatecfo.revoke_member('test-accountant@example.com', 'rehearsal-ws-2');
    rep := concat(rep, 'L4 revoke accountant on ws2: OK', E'\n');
  exception when others then
    rep := concat(rep, 'L4 revoke accountant on ws2: DENIED ', sqlstate, ' ', sqlerrm, E'\n');
  end;

  -- L5: SAME JWT claims after revoke — must lose access (live membership check)
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  rep := concat(rep, 'L5 after-revoke read ws2: ',
    rt_test.cnt($q$select * from public.estatecfo_records where workspace_id = 'rehearsal-ws-2'$q$), E'\n');
  rep := concat(rep, 'L5 after-revoke upsert ws2: ',
    rt_test.try($q$select public.upsert_record('ar_invoices','rt-life-2','rehearsal-ws-2','{"amount":2}'::jsonb)$q$), E'\n');
  execute 'set local role none';

  -- L6: audit rows for grant + revoke
  select count(*) into n from estatecfo.audit_log
   where workspace_id = 'rehearsal-ws-2'
     and action in ('membership.grant','membership.revoke')
     and target = uid::text;
  rep := concat(rep, 'L6 audit grant+revoke rows for accountant on ws2: ', n::text, E'\n');

  -- L7: append-only
  begin
    delete from estatecfo.audit_log where workspace_id = 'rehearsal-ws-2' and target = uid::text;
    rep := concat(rep, 'L7 delete audit_log: UNEXPECTED OK', E'\n');
  exception when others then
    rep := concat(rep, 'L7 delete audit_log: ', sqlstate, ' ', sqlerrm, E'\n');
  end;

  -- L8: last-owner protect on rehearsal-ws-2 (viewer is owner)
  begin
    perform estatecfo.revoke_member('test-viewer@example.com', 'rehearsal-ws-2');
    rep := concat(rep, 'L8 revoke last owner: UNEXPECTED OK', E'\n');
  exception when others then
    rep := concat(rep, 'L8 revoke last owner: ', sqlstate, ' ', sqlerrm, E'\n');
  end;

  -- L9: direct membership insert as authenticated (table privilege, not only schema)
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  begin
    execute 'grant usage on schema estatecfo to authenticated'; -- temporary so we test table privilege
  exception when others then null;
  end;
  rep := concat(rep, 'L9 direct insert estatecfo.user_workspaces: ',
    rt_test.try($q$insert into estatecfo.user_workspaces (user_id, workspace_id, role) values ('d14af46d-0943-4a62-9c50-d18b190fb1f5','rehearsal-ws-2','owner')$q$), E'\n');
  execute 'set local role none';
  begin
    execute 'revoke usage on schema estatecfo from authenticated';
  exception when others then null;
  end;

  raise exception '%', rep;
end $$;
-- Expect L2/L4 OK; L1 DENIED; L3 OK; L5 read 0 + upsert DENIED; L6 >= 2; L7 append-only error; L8 refuse last owner; L9 DENIED
