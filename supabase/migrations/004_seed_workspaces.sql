-- 004_seed_workspaces.sql
-- Seed the default workspace so the app works immediately after sign-up.
-- The trigger below auto-assigns every new user to meridian-ventures as owner.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.user_workspaces (user_id, workspace_id, role)
  VALUES (NEW.id, 'meridian-ventures', 'owner')
  ON CONFLICT (user_id, workspace_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
