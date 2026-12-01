-- Phase 0.5 - 04 rollback. Restores the pre-hardening state captured from production on 2026-11-30/12-01.
-- This reopens the known holes (anon/authenticated broad grants, null-workspace rows, viewer writes,
-- cross-workspace overwrite, broken next_sequence). Use only if hardening breaks the app.
-- Data is not touched. A full pg_dump backup (estatecfo_backup_2026-11-30.sql) also exists.

begin;

create or replace function public.is_workspace_member(ws text)
returns boolean language sql stable security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
  select exists (
    select 1 from public.user_workspaces
    where user_id = auth.uid() and workspace_id = ws
  );
$fn$;

create or replace function public.next_sequence(p_workspace_id text, p_store text, p_prefix text)
returns text language plpgsql security definer
set search_path to 'public','pg_temp' as $fn$
declare v_max int;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'not a member of workspace' using errcode = '42501';
  end if;
  select coalesce(max(cast(nullif(regexp_replace(data->>'id', '[^0-9]', '', 'g'), '') as int)), 0)
  into v_max
  from public.estatecfo_records
  where store_name = p_store and workspace_id = p_workspace_id
  for update;
  return p_prefix || '-' || lpad((v_max + 1)::text, 4, '0');
end $fn$;

create or replace function public.upsert_record(p_store text, p_id text, p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied to workspace %', p_workspace_id;
  end if;
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values (p_store, p_id, p_workspace_id, p_data)
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
end $fn$;

create or replace function public.post_ar_invoice(p_workspace_id text, p_data jsonb)
returns text language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_number text; v_id text;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied';
  end if;
  v_number := public.next_sequence(p_workspace_id, 'ar_invoices', 'INV');
  v_id     := p_data->>'id';
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values ('ar_invoices', v_id, p_workspace_id, p_data || jsonb_build_object('invoiceNumber', v_number))
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
  return v_number;
end $fn$;

create or replace function public.post_credit_note(p_workspace_id text, p_data jsonb)
returns text language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_number text; v_id text;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied';
  end if;
  v_number := public.next_sequence(p_workspace_id, 'ar_credit_notes', 'CN');
  v_id     := p_data->>'id';
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values ('ar_credit_notes', v_id, p_workspace_id, p_data || jsonb_build_object('creditNoteNumber', v_number))
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
  return v_number;
end $fn$;

create or replace function public.apply_ar_payment(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_id text;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied';
  end if;
  v_id := p_data->>'id';
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values ('ar_payments', v_id, p_workspace_id, p_data)
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
end $fn$;

create or replace function public.reconcile_bank(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_id text;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied';
  end if;
  v_id := p_data->>'id';
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values ('fin_bank_reconciliations', v_id, p_workspace_id, p_data)
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
end $fn$;

create or replace function public.post_journal_entry(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_total_debit numeric; v_total_credit numeric; v_id text;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Access denied';
  end if;
  select coalesce(sum((line->>'debit')::numeric), 0), coalesce(sum((line->>'credit')::numeric), 0)
    into v_total_debit, v_total_credit
    from jsonb_array_elements(p_data->'lines') as line;
  if abs(v_total_debit - v_total_credit) > 0.01 then
    raise exception 'Journal does not balance: debit=% credit=%', v_total_debit, v_total_credit;
  end if;
  v_id := p_data->>'id';
  insert into public.estatecfo_records (store_name, id, workspace_id, data)
  values ('fin_journals', v_id, p_workspace_id, p_data)
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now();
end $fn$;

drop policy if exists records_select on public.estatecfo_records;
drop policy if exists records_insert on public.estatecfo_records;
drop policy if exists records_update on public.estatecfo_records;
drop policy if exists records_delete on public.estatecfo_records;

create policy records_select on public.estatecfo_records for select
  using (workspace_id is null or public.is_workspace_member(workspace_id));
create policy records_insert on public.estatecfo_records for insert
  with check (auth.uid() is not null and (workspace_id is null or public.is_workspace_member(workspace_id)));
create policy records_update on public.estatecfo_records for update
  using (auth.uid() is not null and (workspace_id is null or public.is_workspace_member(workspace_id)));
create policy records_delete on public.estatecfo_records for delete
  using (auth.uid() is not null and (workspace_id is null or public.is_workspace_member(workspace_id)));

drop function if exists public.guarded_upsert_record(text, text, text, jsonb);
drop function if exists public.can_write_workspace(text);

alter default privileges in schema public    grant execute on functions to public, anon;
alter default privileges in schema estatecfo grant execute on functions to public, anon;
alter default privileges in schema ar        grant execute on functions to public, anon;

grant execute on all functions in schema public, estatecfo, ar to public, anon, authenticated, service_role;

grant all on public.estatecfo_records to anon, authenticated;
grant all on public.user_workspaces   to anon, authenticated;

commit;
