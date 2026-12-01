-- Phase 0.5 - 02 privileges. Rehearsed on estatecfo-rehearsal. NOT YET APPLIED TO PRODUCTION.
-- Run order: 01 preflight -> 02 privileges -> 03 functions_and_policies -> verify.
-- Rollback: 04_rollback.sql.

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

revoke execute on all functions in schema public    from public, anon;
revoke execute on all functions in schema estatecfo from public, anon;
revoke execute on all functions in schema ar        from public, anon;

alter default privileges in schema public    revoke execute on functions from public, anon;
alter default privileges in schema estatecfo revoke execute on functions from public, anon;
alter default privileges in schema ar        revoke execute on functions from public, anon;

grant execute on function public.is_workspace_member(text)               to authenticated;
grant execute on function estatecfo.has_access(text, text)               to authenticated;
grant execute on function public.next_sequence(text, text, text)         to authenticated;
grant execute on function public.upsert_record(text, text, text, jsonb)  to authenticated;
grant execute on function public.post_ar_invoice(text, jsonb)            to authenticated;
grant execute on function public.apply_ar_payment(text, jsonb)           to authenticated;
grant execute on function public.post_journal_entry(text, jsonb)         to authenticated;
grant execute on function public.post_credit_note(text, jsonb)           to authenticated;
grant execute on function public.reconcile_bank(text, jsonb)             to authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from authenticated;

grant execute on all functions in schema public, estatecfo, ar to service_role;

revoke all on public.estatecfo_records from anon;
revoke all on public.user_workspaces   from anon;

revoke truncate, references, trigger on public.estatecfo_records from authenticated;
revoke truncate, references, trigger on public.user_workspaces   from authenticated;
revoke insert, update, delete        on public.user_workspaces   from authenticated;

commit;
