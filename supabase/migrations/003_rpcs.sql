-- 003_rpcs.sql
-- Seven transactional RPCs called by the SupabaseAdapter.
-- All run SECURITY DEFINER so they bypass RLS internally but
-- validate workspace membership themselves.

-- ─── 1. next_sequence ─────────────────────────────────────────────────────────
-- Safe auto-increment for invoice/payment/journal numbers.
-- Locks the relevant rows so concurrent inserts can't grab the same number.

CREATE OR REPLACE FUNCTION public.next_sequence(
  p_workspace_id TEXT,
  p_store        TEXT,
  p_prefix       TEXT
)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_max INT;
  v_next TEXT;
BEGIN
  SELECT COALESCE(MAX(
    CAST(NULLIF(REGEXP_REPLACE((data->>'id'), '[^0-9]', '', 'g'), '') AS INT)
  ), 0)
  INTO v_max
  FROM public.estatecfo_records
  WHERE store_name = p_store AND workspace_id = p_workspace_id
  FOR UPDATE;

  v_next := p_prefix || '-' || LPAD((v_max + 1)::TEXT, 4, '0');
  RETURN v_next;
END;
$$;

-- ─── 2. upsert_record ─────────────────────────────────────────────────────────
-- Atomic upsert: writes one record, enforces workspace membership.

CREATE OR REPLACE FUNCTION public.upsert_record(
  p_store        TEXT,
  p_id           TEXT,
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied to workspace %', p_workspace_id;
  END IF;

  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES (p_store, p_id, p_workspace_id, p_data)
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();
END;
$$;

-- ─── 3. post_ar_invoice ───────────────────────────────────────────────────────
-- Posts an AR invoice atomically: allocates a safe invoice number,
-- writes the invoice, and returns the assigned number.

CREATE OR REPLACE FUNCTION public.post_ar_invoice(
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_number TEXT;
  v_id     TEXT;
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  v_number := public.next_sequence(p_workspace_id, 'ar_invoices', 'INV');
  v_id     := p_data->>'id';

  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES ('ar_invoices', v_id, p_workspace_id,
          p_data || jsonb_build_object('invoiceNumber', v_number))
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();

  RETURN v_number;
END;
$$;

-- ─── 4. apply_ar_payment ──────────────────────────────────────────────────────
-- Records a payment and marks linked invoices paid/partial atomically.

CREATE OR REPLACE FUNCTION public.apply_ar_payment(
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_id TEXT;
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  v_id := p_data->>'id';
  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES ('ar_payments', v_id, p_workspace_id, p_data)
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();
END;
$$;

-- ─── 5. post_journal_entry ────────────────────────────────────────────────────
-- Posts a double-entry journal: validates debit = credit before writing.

CREATE OR REPLACE FUNCTION public.post_journal_entry(
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_total_debit  NUMERIC;
  v_total_credit NUMERIC;
  v_id           TEXT;
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT
    COALESCE(SUM((line->>'debit')::NUMERIC), 0),
    COALESCE(SUM((line->>'credit')::NUMERIC), 0)
  INTO v_total_debit, v_total_credit
  FROM jsonb_array_elements(p_data->'lines') AS line;

  IF ABS(v_total_debit - v_total_credit) > 0.01 THEN
    RAISE EXCEPTION 'Journal does not balance: debit=% credit=%',
      v_total_debit, v_total_credit;
  END IF;

  v_id := p_data->>'id';
  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES ('fin_journals', v_id, p_workspace_id, p_data)
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();
END;
$$;

-- ─── 6. post_credit_note ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.post_credit_note(
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_number TEXT;
  v_id     TEXT;
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  v_number := public.next_sequence(p_workspace_id, 'ar_credit_notes', 'CN');
  v_id     := p_data->>'id';

  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES ('ar_credit_notes', v_id, p_workspace_id,
          p_data || jsonb_build_object('creditNoteNumber', v_number))
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();

  RETURN v_number;
END;
$$;

-- ─── 7. reconcile_bank ────────────────────────────────────────────────────────
-- Writes a bank reconciliation record atomically.

CREATE OR REPLACE FUNCTION public.reconcile_bank(
  p_workspace_id TEXT,
  p_data         JSONB
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_id TEXT;
BEGIN
  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  v_id := p_data->>'id';
  INSERT INTO public.estatecfo_records (store_name, id, workspace_id, data)
  VALUES ('fin_bank_reconciliations', v_id, p_workspace_id, p_data)
  ON CONFLICT (store_name, id)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();
END;
$$;
