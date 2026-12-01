-- Phase 0.5 - 03 functions and policies. Rehearsed on estatecfo-rehearsal. NOT YET APPLIED TO PRODUCTION.
-- Fixes:
--   * viewers could write: writes now require role accountant or higher (estatecfo.has_access)
--   * SECURITY DEFINER upserts could overwrite another workspace's row (primary key is store_name+id)
--   * next_sequence used FOR UPDATE with an aggregate and always failed
--   * membership is read from estatecfo.user_workspaces (single source of truth)
-- Deliberately NOT changed here: handle_new_user() and the on_auth_user_created trigger (see README).

begin;

do $$
begin
  if to_regclass('public.rehearsal_marker') is not null then
    raise exception 'REHEARSAL project detected - this is the production script';
  end if;
  if not exists (select 1 from estatecfo.workspaces where id = 'meridian-ventures') then
    raise exception 'meridian-ventures workspace not found - wrong project?';
  end if;
end $$;

create or replace function public.is_workspace_member(ws text)
returns boolean language sql stable security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
  select estatecfo.has_access(ws, 'viewer')
$fn$;

create or replace function public.can_write_workspace(ws text)
returns boolean language sql stable security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
  select estatecfo.has_access(ws, 'accountant')
$fn$;
revoke execute on function public.can_write_workspace(text) from public, anon;
grant  execute on function public.can_write_workspace(text) to authenticated, service_role;

create or replace function public.guarded_upsert_record(p_store text, p_id text, p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','pg_temp' as $fn$
declare n bigint;
begin
  if p_id is null or p_workspace_id is null then
    raise exception 'id and workspace are required' using errcode = '22023';
  end if;
  insert into public.estatecfo_records as r (store_name, id, workspace_id, data)
  values (p_store, p_id, p_workspace_id, p_data)
  on conflict (store_name, id)
  do update set data = excluded.data, updated_at = now()
  where r.workspace_id = excluded.workspace_id;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'record belongs to a different workspace' using errcode = '42501';
  end if;
end $fn$;
revoke execute on function public.guarded_upsert_record(text,text,text,jsonb) from public, anon, authenticated;
grant  execute on function public.guarded_upsert_record(text,text,text,jsonb) to service_role;

create or replace function public.next_sequence(p_workspace_id text, p_store text, p_prefix text)
returns text language plpgsql security definer
set search_path to 'public','pg_temp' as $fn$
declare v_max bigint;
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'not authorised for workspace' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id || '|' || p_store, 0));
  select coalesce(max(cast(nullif(regexp_replace(data->>'id', '[^0-9]', '', 'g'), '') as bigint)), 0)
    into v_max
    from public.estatecfo_records
   where store_name = p_store and workspace_id = p_workspace_id;
  return p_prefix || '-' || lpad((v_max + 1)::text, 4, '0');
end $fn$;

create or replace function public.upsert_record(p_store text, p_id text, p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform public.guarded_upsert_record(p_store, p_id, p_workspace_id, p_data);
end $fn$;

create or replace function public.post_ar_invoice(p_workspace_id text, p_data jsonb)
returns text language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_number text;
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  v_number := public.next_sequence(p_workspace_id, 'ar_invoices', 'INV');
  perform public.guarded_upsert_record('ar_invoices', p_data->>'id', p_workspace_id,
          p_data || jsonb_build_object('invoiceNumber', v_number));
  return v_number;
end $fn$;

create or replace function public.post_credit_note(p_workspace_id text, p_data jsonb)
returns text language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_number text;
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  v_number := public.next_sequence(p_workspace_id, 'ar_credit_notes', 'CN');
  perform public.guarded_upsert_record('ar_credit_notes', p_data->>'id', p_workspace_id,
          p_data || jsonb_build_object('creditNoteNumber', v_number));
  return v_number;
end $fn$;

create or replace function public.apply_ar_payment(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform public.guarded_upsert_record('ar_payments', p_data->>'id', p_workspace_id, p_data);
end $fn$;

create or replace function public.reconcile_bank(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform public.guarded_upsert_record('fin_bank_reconciliations', p_data->>'id', p_workspace_id, p_data);
end $fn$;

create or replace function public.post_journal_entry(p_workspace_id text, p_data jsonb)
returns void language plpgsql security definer
set search_path to 'public','estatecfo','ar','ros','pg_temp' as $fn$
declare v_total_debit numeric; v_total_credit numeric;
begin
  if not public.can_write_workspace(p_workspace_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select coalesce(sum((line->>'debit')::numeric), 0), coalesce(sum((line->>'credit')::numeric), 0)
    into v_total_debit, v_total_credit
    from jsonb_array_elements(p_data->'lines') as line;
  if abs(v_total_debit - v_total_credit) > 0.01 then
    raise exception 'Journal does not balance: debit=% credit=%', v_total_debit, v_total_credit
      using errcode = '22023';
  end if;
  perform public.guarded_upsert_record('fin_journals', p_data->>'id', p_workspace_id, p_data);
end $fn$;

drop policy if exists records_select on public.estatecfo_records;
drop policy if exists records_insert on public.estatecfo_records;
drop policy if exists records_update on public.estatecfo_records;
drop policy if exists records_delete on public.estatecfo_records;

create policy records_select on public.estatecfo_records for select
  using (workspace_id is not null and public.is_workspace_member(workspace_id));
create policy records_insert on public.estatecfo_records for insert
  with check (auth.uid() is not null and workspace_id is not null and public.can_write_workspace(workspace_id));
create policy records_update on public.estatecfo_records for update
  using      (auth.uid() is not null and workspace_id is not null and public.can_write_workspace(workspace_id))
  with check (auth.uid() is not null and workspace_id is not null and public.can_write_workspace(workspace_id));
create policy records_delete on public.estatecfo_records for delete
  using (auth.uid() is not null and workspace_id is not null and public.can_write_workspace(workspace_id));

commit;
