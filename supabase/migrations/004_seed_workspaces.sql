-- 004_seed_workspaces.sql
-- DEPRECATED (Phase 0.5, decision D2: invite-only).
-- This file used to create a trigger that made every new signup an owner of meridian-ventures.
-- New users now receive no workspace access; membership is granted by an administrator
-- via estatecfo.provision_member() (see supabase/phase0_5/06_provision_member.sql).
-- Production has no on_auth_user_created trigger (verified 2026-12-01).

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN NEW;
END;
$$;
