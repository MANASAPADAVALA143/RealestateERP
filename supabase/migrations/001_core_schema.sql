-- 001_core_schema.sql
-- Generic document store: one table covers all 30+ IndexedDB stores.
-- Each row = one record. The JSON blob mirrors IndexedDB 1:1 so the
-- SupabaseAdapter can be a drop-in replacement for IndexedDbAdapter.

-- ─── Workspace membership ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.user_workspaces (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id  TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member','viewer')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, workspace_id)
);

-- ─── Generic document store ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.estatecfo_records (
  store_name    TEXT        NOT NULL,
  id            TEXT        NOT NULL,
  workspace_id  TEXT,
  tenant_id     TEXT,
  job_id        TEXT,
  data          JSONB       NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (store_name, id)
);

-- Indexes for the three IndexName values the adapter queries by
CREATE INDEX IF NOT EXISTS idx_records_workspace  ON public.estatecfo_records (store_name, workspace_id);
CREATE INDEX IF NOT EXISTS idx_records_tenant     ON public.estatecfo_records (store_name, tenant_id);
CREATE INDEX IF NOT EXISTS idx_records_job        ON public.estatecfo_records (store_name, job_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_records_updated_at ON public.estatecfo_records;
CREATE TRIGGER trg_records_updated_at
  BEFORE UPDATE ON public.estatecfo_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
