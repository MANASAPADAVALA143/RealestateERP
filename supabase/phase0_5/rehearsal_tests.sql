-- Phase 0.5 role/isolation test harness. REHEARSAL PROJECT ONLY (estatecfo-rehearsal).
-- Run the sections in order, each as its own SQL Editor run.
-- Section 3 always ends with an intentional error whose text is the report; the transaction rolls back,
-- so no data changes. User ids below are the rehearsal auth users and do not exist in production.
--
-- Expected report (owner/accountant on meridian-ventures, viewer is viewer there and owner of rehearsal-ws-2):
--   anon:                 every read, write and function call DENIED 42501
--   owner, accountant:    ws1 reads=1, ws2 reads=0, null-ws reads=0; ws1 writes and RPCs OK;
--                         ws2 writes/RPCs DENIED; X1/X3 "record belongs to a different workspace"; X6 unbalanced DENIED
--   viewer:               ws1 reads=1; ws1 writes/RPCs DENIED (read-only); ws2 writes/RPCs OK (owner there)
--   unassigned (valid login, no membership): every read 0 or DENIED, every write/RPC DENIED
--   everyone:             W3 (null workspace) DENIED, W7 and W8 (membership self-grant) DENIED

-- ============ Section 1: seed (rehearsal) ============
begin;
do $$ begin
  if to_regclass('public.rehearsal_marker') is null then
    raise exception 'NOT THE REHEARSAL PROJECT - aborting';
  end if;
end $$;

insert into estatecfo.workspaces (id, name) values ('rehearsal-ws-2', 'Rehearsal Workspace 2')
on conflict do nothing;

insert into public.user_workspaces (user_id, workspace_id, role) values
  ('50483d13-ef65-4094-bba5-018ad7054336', 'meridian-ventures', 'owner'),
  ('d14af46d-0943-4a62-9c50-d18b190fb1f5', 'meridian-ventures', 'member'),
  ('e03768e5-f7b9-4575-9734-236d4b3861b9', 'meridian-ventures', 'viewer'),
  ('e03768e5-f7b9-4575-9734-236d4b3861b9', 'rehearsal-ws-2',    'owner')
on conflict do nothing;

insert into estatecfo.user_workspaces (user_id, workspace_id, role) values
  ('50483d13-ef65-4094-bba5-018ad7054336', 'meridian-ventures', 'owner'),
  ('d14af46d-0943-4a62-9c50-d18b190fb1f5', 'meridian-ventures', 'accountant'),
  ('e03768e5-f7b9-4575-9734-236d4b3861b9', 'meridian-ventures', 'viewer'),
  ('e03768e5-f7b9-4575-9734-236d4b3861b9', 'rehearsal-ws-2',    'owner')
on conflict do nothing;

insert into public.estatecfo_records (store_name, id, workspace_id, data) values
  ('ar_invoices', 'rt-inv-ws1',  'meridian-ventures', '{"amount": 100}'),
  ('ar_invoices', 'rt-inv-ws2',  'rehearsal-ws-2',    '{"amount": 999}'),
  ('ar_invoices', 'rt-inv-null', null,                '{"amount": 1}')
on conflict do nothing;
commit;

-- ============ Section 2: helpers (rehearsal) ============
create schema if not exists rt_test;
grant usage on schema rt_test to public;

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

-- ============ Section 3: the tests ============
do $$
declare
  rep text := '';
  u record;
begin
  for u in
    select * from (values
      ('owner',      '50483d13-ef65-4094-bba5-018ad7054336'),
      ('accountant', 'd14af46d-0943-4a62-9c50-d18b190fb1f5'),
      ('viewer',     'e03768e5-f7b9-4575-9734-236d4b3861b9'),
      ('unassigned', '00000000-0000-4000-8000-0000000000aa'),
      ('anon',       null::text)
    ) as v(label, uid)
  loop
    rep := concat(rep, '== ', u.label, E'\n');
    if u.uid is null then
      execute 'set local role anon';
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    else
      execute 'set local role authenticated';
      perform set_config('request.jwt.claims', json_build_object('sub', u.uid, 'role', 'authenticated')::text, true);
    end if;

    rep := concat(rep, 'R1 read ws1 records: ', rt_test.cnt($q$select * from public.estatecfo_records where workspace_id = 'meridian-ventures'$q$), E'\n');
    rep := concat(rep, 'R2 read ws2 records: ', rt_test.cnt($q$select * from public.estatecfo_records where workspace_id = 'rehearsal-ws-2'$q$), E'\n');
    rep := concat(rep, 'R3 read null-ws records: ', rt_test.cnt($q$select * from public.estatecfo_records where workspace_id is null$q$), E'\n');
    rep := concat(rep, 'R4 read memberships: ', rt_test.cnt($q$select * from public.user_workspaces$q$), E'\n');
    rep := concat(rep, 'R5 read estatecfo.workspaces: ', rt_test.cnt($q$select * from estatecfo.workspaces$q$), E'\n');
    rep := concat(rep, 'R6 read estatecfo.connectors: ', rt_test.cnt($q$select * from estatecfo.connectors$q$), E'\n');
    rep := concat(rep, 'R7 read estatecfo.user_workspaces: ', rt_test.cnt($q$select * from estatecfo.user_workspaces$q$), E'\n');
    rep := concat(rep, 'R8 read estatecfo.audit_log: ', rt_test.cnt($q$select * from estatecfo.audit_log$q$), E'\n');
    rep := concat(rep, 'W1 insert ws1: ', rt_test.try($q$insert into public.estatecfo_records (store_name, id, workspace_id, data) values ('ar_invoices', 'rt-t-ins1', 'meridian-ventures', '{}')$q$), E'\n');
    rep := concat(rep, 'W2 insert ws2: ', rt_test.try($q$insert into public.estatecfo_records (store_name, id, workspace_id, data) values ('ar_invoices', 'rt-t-ins2', 'rehearsal-ws-2', '{}')$q$), E'\n');
    rep := concat(rep, 'W3 insert null-ws: ', rt_test.try($q$insert into public.estatecfo_records (store_name, id, workspace_id, data) values ('ar_invoices', 'rt-t-ins3', null, '{}')$q$), E'\n');
    rep := concat(rep, 'W4 update ws1 record: ', rt_test.try($q$update public.estatecfo_records set data = '{"amount": 5}' where id = 'rt-inv-ws1'$q$), E'\n');
    rep := concat(rep, 'W5 update ws2 record: ', rt_test.try($q$update public.estatecfo_records set data = '{"amount": 5}' where id = 'rt-inv-ws2'$q$), E'\n');
    rep := concat(rep, 'W6 delete ws1 record: ', rt_test.try($q$delete from public.estatecfo_records where id = 'rt-inv-ws1'$q$), E'\n');
    rep := concat(rep, 'W7 insert membership: ', rt_test.try($q$insert into public.user_workspaces (user_id, workspace_id, role) values (auth.uid(), 'rehearsal-ws-2', 'owner')$q$), E'\n');
    rep := concat(rep, 'W8 self-grant estatecfo membership: ', rt_test.try($q$insert into estatecfo.user_workspaces (user_id, workspace_id, role) values (auth.uid(), 'meridian-ventures', 'owner')$q$), E'\n');
    rep := concat(rep, 'F1 next_sequence ws1: ', rt_test.try($q$select public.next_sequence('meridian-ventures', 'invoice', 'INV')$q$), E'\n');
    rep := concat(rep, 'F2 next_sequence ws2: ', rt_test.try($q$select public.next_sequence('rehearsal-ws-2', 'invoice', 'INV')$q$), E'\n');
    rep := concat(rep, 'F3 upsert ws1: ', rt_test.try($q$select public.upsert_record('ar_invoices', 'rt-t-up1', 'meridian-ventures', '{}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'F4 upsert ws2: ', rt_test.try($q$select public.upsert_record('ar_invoices', 'rt-t-up2', 'rehearsal-ws-2', '{}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X1 overwrite ws2 row via upsert: ', rt_test.try($q$select public.upsert_record('ar_invoices', 'rt-inv-ws2', 'meridian-ventures', '{"amount": -1}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X2 post_ar_invoice ws1: ', rt_test.try($q$select public.post_ar_invoice('meridian-ventures', '{"id": "rt-t-inv9", "amount": 10}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X3 post_ar_invoice overwrite ws2: ', rt_test.try($q$select public.post_ar_invoice('meridian-ventures', '{"id": "rt-inv-ws2", "amount": -1}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X4 apply_ar_payment ws1: ', rt_test.try($q$select public.apply_ar_payment('meridian-ventures', '{"id": "rt-t-pay1"}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X5 journal balanced ws1: ', rt_test.try($q$select public.post_journal_entry('meridian-ventures', '{"id": "rt-t-je1", "lines": [{"debit": 10, "credit": 0}, {"debit": 0, "credit": 10}]}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X6 journal unbalanced ws1: ', rt_test.try($q$select public.post_journal_entry('meridian-ventures', '{"id": "rt-t-je2", "lines": [{"debit": 10, "credit": 0}]}'::jsonb)$q$), E'\n');
    rep := concat(rep, 'X7 reconcile_bank ws1: ', rt_test.try($q$select public.reconcile_bank('meridian-ventures', '{"id": "rt-t-rb1"}'::jsonb)$q$), E'\n');

    execute 'set local role none';
  end loop;

  raise exception '%', rep;
end $$;

-- ============ Section 4: cleanup helpers when finished (rehearsal) ============
-- drop schema rt_test cascade;
