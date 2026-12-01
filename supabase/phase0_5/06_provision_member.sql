-- Phase 0.5 - 06 administrator-controlled membership. REHEARSAL ONLY until separately approved for production.
-- Only service_role (and the SQL Editor's postgres role) can run these. They are never callable from the browser.
-- Usage, from the SQL Editor after the person has an auth account:
--   select estatecfo.provision_member('owner@example.com', 'meridian-ventures', 'owner');
--   select estatecfo.provision_member('person@example.com', 'meridian-ventures', 'accountant');
--   select estatecfo.revoke_member('person@example.com', 'meridian-ventures');

begin;

do $$
begin
  if to_regclass('public.rehearsal_marker') is null then
    raise exception 'NOT THE REHEARSAL PROJECT - aborting';
  end if;
end $$;

create or replace function estatecfo.provision_member(p_email text, p_workspace_id text, p_role text)
returns void language plpgsql security definer
set search_path to 'estatecfo','public','auth','pg_temp' as $fn$
declare v_user uuid;
begin
  if p_role not in ('owner','admin','accountant','viewer') then
    raise exception 'invalid role %', p_role using errcode = '22023';
  end if;
  if not exists (select 1 from estatecfo.workspaces where id = p_workspace_id) then
    raise exception 'unknown workspace %', p_workspace_id using errcode = '22023';
  end if;
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then
    raise exception 'no auth user with email %', p_email using errcode = '22023';
  end if;
  insert into estatecfo.user_workspaces (user_id, workspace_id, role)
  values (v_user, p_workspace_id, p_role)
  on conflict (user_id, workspace_id) do update set role = excluded.role;
end $fn$;

create or replace function estatecfo.revoke_member(p_email text, p_workspace_id text)
returns void language plpgsql security definer
set search_path to 'estatecfo','public','auth','pg_temp' as $fn$
declare v_user uuid; v_role text;
begin
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then
    raise exception 'no auth user with email %', p_email using errcode = '22023';
  end if;
  select role into v_role from estatecfo.user_workspaces
   where user_id = v_user and workspace_id = p_workspace_id;
  if v_role is null then
    raise exception 'user is not a member of %', p_workspace_id using errcode = '22023';
  end if;
  if v_role = 'owner' and (select count(*) from estatecfo.user_workspaces
                            where workspace_id = p_workspace_id and role = 'owner') = 1 then
    raise exception 'refusing to remove the last owner of %', p_workspace_id using errcode = '22023';
  end if;
  delete from estatecfo.user_workspaces where user_id = v_user and workspace_id = p_workspace_id;
end $fn$;

revoke execute on function estatecfo.provision_member(text, text, text) from public, anon, authenticated;
revoke execute on function estatecfo.revoke_member(text, text)          from public, anon, authenticated;
grant  execute on function estatecfo.provision_member(text, text, text) to service_role;
grant  execute on function estatecfo.revoke_member(text, text)          to service_role;

commit;
