-- Phase 0.5 - 05 invite-only membership. REHEARSAL ONLY until separately approved for production.
-- Decision D2: new signups receive NO workspace access. Membership in estatecfo.user_workspaces is granted only by an
-- administrator through estatecfo.provision_member() (06). Run after 02 and 03.
-- Production variant: replace the guard below with the production guard from 02 once production is approved.

begin;

do $$
begin
  if to_regclass('public.rehearsal_marker') is null then
    raise exception 'NOT THE REHEARSAL PROJECT - aborting';
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path to 'public','pg_temp' as $fn$
begin
  return new;
end $fn$;

do $$
begin
  execute 'drop trigger if exists on_auth_user_created on auth.users';
exception when insufficient_privilege then
  raise notice 'could not drop on_auth_user_created (not owner of auth.users); no-op function above already neutralises it';
end $$;

revoke all on estatecfo.user_workspaces from anon;
revoke insert, update, delete, truncate, references, trigger on estatecfo.user_workspaces from authenticated;

commit;
