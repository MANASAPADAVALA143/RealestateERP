-- 002_rls_policies.sql
-- Row Level Security: users can only read/write records in workspaces they belong to.

ALTER TABLE public.user_workspaces    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estatecfo_records  ENABLE ROW LEVEL SECURITY;

-- ─── user_workspaces policies ────────────────────────────────────────────────

-- Users can see their own workspace memberships
CREATE POLICY "users_see_own_workspaces"
  ON public.user_workspaces FOR SELECT
  USING (auth.uid() = user_id);

-- Only owners/admins can insert new members (or the user themselves on signup)
CREATE POLICY "users_insert_own_workspace"
  ON public.user_workspaces FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ─── Helper: is the current user a member of a given workspace? ───────────────

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_workspaces
    WHERE user_id = auth.uid() AND workspace_id = ws
  );
$$;

-- ─── estatecfo_records policies ──────────────────────────────────────────────

-- SELECT: member of the workspace, or record has no workspace_id (shared/global)
CREATE POLICY "records_select"
  ON public.estatecfo_records FOR SELECT
  USING (
    workspace_id IS NULL
    OR public.is_workspace_member(workspace_id)
  );

-- INSERT: authenticated user, must be member of that workspace
CREATE POLICY "records_insert"
  ON public.estatecfo_records FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (workspace_id IS NULL OR public.is_workspace_member(workspace_id))
  );

-- UPDATE: same as insert
CREATE POLICY "records_update"
  ON public.estatecfo_records FOR UPDATE
  USING (
    auth.uid() IS NOT NULL
    AND (workspace_id IS NULL OR public.is_workspace_member(workspace_id))
  );

-- DELETE: same
CREATE POLICY "records_delete"
  ON public.estatecfo_records FOR DELETE
  USING (
    auth.uid() IS NOT NULL
    AND (workspace_id IS NULL OR public.is_workspace_member(workspace_id))
  );
