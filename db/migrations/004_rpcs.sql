-- Migration 004: Transactional RPCs (Phase 5.5)
-- Seven SECURITY DEFINER plpgsql functions called via supabase.rpc().
-- All run inside a single transaction; any error rolls back the whole operation.
-- Run AFTER 002_ar_schema.sql.
--
-- D6: Transactional workflows via PostgreSQL plpgsql + supabase.rpc()
-- D9: Group currency = INR; functional_to_group = 1.0 for all ROS journals

-- ── 1. post_invoice ───────────────────────────────────────────────────────────
-- Transitions invoice Draft→Posted, writes the AR journal + lines.
-- p_journal_lines: [{account_code, account_name, debit, credit, txn_amount,
--                    entity_id, property_id, tenant_id, invoice_id}]
CREATE OR REPLACE FUNCTION ar.post_invoice(
  p_workspace_id  text,
  p_invoice_id    text,
  p_posting_date  date,
  p_period        text,
  p_journal_lines jsonb,
  p_created_by    text DEFAULT ''
) RETURNS text   -- returns journal number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_inv        ar.invoices%ROWTYPE;
  v_jnl_id     text := gen_random_uuid()::text;
  v_jnl_number text;
  v_line       jsonb;
BEGIN
  -- Auth check
  IF NOT estatecfo.has_access(p_workspace_id, 'accountant') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  -- Load and validate invoice
  SELECT * INTO v_inv FROM ar.invoices
  WHERE id = p_invoice_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_inv.status NOT IN ('Approved') THEN
    RAISE EXCEPTION 'Invoice must be Approved before posting (current: %)', v_inv.status;
  END IF;

  -- Allocate journal number
  v_jnl_number := ar.next_counter(p_workspace_id, 'journal');

  -- Insert journal header
  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    created_by, created_at
  ) VALUES (
    v_jnl_id, p_workspace_id, v_jnl_number, p_posting_date, p_period,
    v_inv.entity_id, v_inv.property_id,
    'Invoice ' || v_inv.number,
    'invoice', p_invoice_id, v_inv.currency,
    'INR', 1.0,
    p_created_by, now()
  );

  -- Insert journal lines
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_journal_lines) LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_jnl_id, p_workspace_id,
      v_line->>'account_code', coalesce(v_line->>'account_name', ''),
      coalesce((v_line->>'debit')::numeric,  0),
      coalesce((v_line->>'credit')::numeric, 0),
      coalesce((v_line->>'txn_amount')::numeric, 0),
      v_line->>'entity_id', v_line->>'property_id',
      v_line->>'tenant_id', v_line->>'invoice_id'
    );
  END LOOP;

  -- Update invoice status
  UPDATE ar.invoices SET
    status       = 'Posted',
    posting_date = p_posting_date,
    journal_id   = v_jnl_id
  WHERE id = p_invoice_id AND workspace_id = p_workspace_id;

  RETURN v_jnl_number;
END;
$$;

-- ── 2. record_payment ─────────────────────────────────────────────────────────
-- Inserts a payment, allocates to invoices, writes receipt journal + lines.
-- p_allocations: [{invoice_id, amount}]
-- p_journal_lines: [{account_code, account_name, debit, credit, txn_amount, ...}]
CREATE OR REPLACE FUNCTION ar.record_payment(
  p_workspace_id  text,
  p_payment_id    text,
  p_tenant_id     text,
  p_entity_id     text,
  p_received_date date,
  p_amount        numeric,
  p_currency      text,
  p_bank_account  text,
  p_method        text,
  p_reference     text,
  p_fx            jsonb,
  p_allocations   jsonb,   -- [{invoice_id, amount}]
  p_journal_lines jsonb,
  p_period        text,
  p_created_by    text DEFAULT ''
) RETURNS text   -- returns receipt number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_rct_number  text;
  v_jnl_id      text := gen_random_uuid()::text;
  v_jnl_number  text;
  v_alloc       jsonb;
  v_alloc_total numeric := 0;
  v_line        jsonb;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'accountant') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  v_rct_number := ar.next_counter(p_workspace_id, 'receipt');
  v_jnl_number := ar.next_counter(p_workspace_id, 'journal');

  -- Compute allocated total
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    v_alloc_total := v_alloc_total + (v_alloc->>'amount')::numeric;
  END LOOP;

  -- Insert payment
  INSERT INTO ar.payments (
    id, workspace_id, number, tenant_id, entity_id,
    received_date, amount, unallocated_amount,
    currency, bank_account, method, reference,
    status, fx, journal_ids, created_by, created_at
  ) VALUES (
    p_payment_id, p_workspace_id, v_rct_number, p_tenant_id, p_entity_id,
    p_received_date, p_amount, p_amount - v_alloc_total,
    p_currency, p_bank_account, p_method, p_reference,
    'Posted', p_fx, ARRAY[v_jnl_id], p_created_by, now()
  );

  -- Insert allocations
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    INSERT INTO ar.payment_allocations (
      id, workspace_id, payment_id, invoice_id, amount, allocated_date, journal_id, created_at
    ) VALUES (
      gen_random_uuid()::text, p_workspace_id,
      p_payment_id, v_alloc->>'invoice_id',
      (v_alloc->>'amount')::numeric,
      p_received_date, v_jnl_id, now()
    );
  END LOOP;

  -- Journal header
  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    created_by, created_at
  )
  SELECT
    v_jnl_id, p_workspace_id, v_jnl_number, p_received_date, p_period,
    p_entity_id, t.property_id, 'Receipt ' || v_rct_number,
    'payment', p_payment_id, p_currency,
    'INR', 1.0,
    p_created_by, now()
  FROM ar.tenants t
  WHERE t.id = p_tenant_id AND t.workspace_id = p_workspace_id;

  -- Journal lines
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_journal_lines) LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_jnl_id, p_workspace_id,
      v_line->>'account_code', coalesce(v_line->>'account_name', ''),
      coalesce((v_line->>'debit')::numeric,  0),
      coalesce((v_line->>'credit')::numeric, 0),
      coalesce((v_line->>'txn_amount')::numeric, 0),
      v_line->>'entity_id', v_line->>'property_id',
      v_line->>'tenant_id', v_line->>'invoice_id'
    );
  END LOOP;

  RETURN v_rct_number;
END;
$$;

-- ── 3. approve_credit_note ────────────────────────────────────────────────────
-- Approves a Draft credit note, writes CN journal + lines, reduces invoice balance.
CREATE OR REPLACE FUNCTION ar.approve_credit_note(
  p_workspace_id  text,
  p_cn_id         text,
  p_approved_by   text,
  p_posting_date  date,
  p_period        text,
  p_journal_lines jsonb,
  p_created_by    text DEFAULT ''
) RETURNS text   -- returns CN number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_cn         ar.credit_notes%ROWTYPE;
  v_jnl_id     text := gen_random_uuid()::text;
  v_jnl_number text;
  v_line       jsonb;
  v_inv        ar.invoices%ROWTYPE;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'admin') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  SELECT * INTO v_cn FROM ar.credit_notes
  WHERE id = p_cn_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Credit note not found'; END IF;
  IF v_cn.status != 'Draft' THEN
    RAISE EXCEPTION 'Credit note is not in Draft status (current: %)', v_cn.status;
  END IF;

  SELECT * INTO v_inv FROM ar.invoices
  WHERE id = v_cn.invoice_id AND workspace_id = p_workspace_id;

  v_jnl_number := ar.next_counter(p_workspace_id, 'journal');

  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    created_by, created_at
  ) VALUES (
    v_jnl_id, p_workspace_id, v_jnl_number, p_posting_date, p_period,
    v_cn.entity_id, v_inv.property_id, 'Credit Note ' || v_cn.number,
    'credit_note', p_cn_id, v_inv.currency,
    'INR', 1.0,
    p_created_by, now()
  );

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_journal_lines) LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_jnl_id, p_workspace_id,
      v_line->>'account_code', coalesce(v_line->>'account_name', ''),
      coalesce((v_line->>'debit')::numeric,  0),
      coalesce((v_line->>'credit')::numeric, 0),
      coalesce((v_line->>'txn_amount')::numeric, 0),
      v_line->>'entity_id', v_line->>'property_id',
      v_line->>'tenant_id', v_line->>'invoice_id'
    );
  END LOOP;

  UPDATE ar.credit_notes SET
    status      = 'Posted',
    approved_by = p_approved_by,
    approved_at = now(),
    journal_id  = v_jnl_id
  WHERE id = p_cn_id AND workspace_id = p_workspace_id;

  RETURN v_cn.number;
END;
$$;

-- ── 4. reverse_journal ────────────────────────────────────────────────────────
-- Creates a reversing journal entry (all debits↔credits swapped).
CREATE OR REPLACE FUNCTION ar.reverse_journal(
  p_workspace_id   text,
  p_journal_id     text,
  p_reversal_date  date,
  p_period         text,
  p_reason         text,
  p_created_by     text DEFAULT ''
) RETURNS text   -- returns reversal journal number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_orig       ar.journals%ROWTYPE;
  v_rev_id     text := gen_random_uuid()::text;
  v_rev_number text;
  v_line       ar.journal_lines%ROWTYPE;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'admin') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  SELECT * INTO v_orig FROM ar.journals
  WHERE id = p_journal_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Journal not found'; END IF;
  IF v_orig.reversed_by IS NOT NULL THEN
    RAISE EXCEPTION 'Journal has already been reversed';
  END IF;

  v_rev_number := ar.next_counter(p_workspace_id, 'journal');

  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    reverses, created_by, created_at
  ) VALUES (
    v_rev_id, p_workspace_id, v_rev_number, p_reversal_date, p_period,
    v_orig.entity_id, v_orig.property_id,
    'Reversal of ' || v_orig.number || ': ' || p_reason,
    'reversal', v_orig.source_id, v_orig.currency,
    'INR', 1.0,
    p_journal_id, p_created_by, now()
  );

  -- Mirror lines with debits and credits swapped
  FOR v_line IN
    SELECT * FROM ar.journal_lines WHERE journal_id = p_journal_id
  LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_rev_id, p_workspace_id,
      v_line.account_code, v_line.account_name,
      v_line.credit, v_line.debit, -v_line.txn_amount,
      v_line.entity_id, v_line.property_id, v_line.tenant_id, v_line.invoice_id
    );
  END LOOP;

  -- Mark original as reversed
  UPDATE ar.journals SET reversed_by = v_rev_id
  WHERE id = p_journal_id AND workspace_id = p_workspace_id;

  RETURN v_rev_number;
END;
$$;

-- ── 5. settle_deposit ─────────────────────────────────────────────────────────
-- Marks a deposit as Refunded or Applied, writes the settlement journal.
CREATE OR REPLACE FUNCTION ar.settle_deposit(
  p_workspace_id    text,
  p_deposit_id      text,
  p_action          text,   -- 'Refunded' | 'Applied'
  p_settled_date    date,
  p_period          text,
  p_applied_invoice text,   -- required when action = 'Applied'
  p_journal_lines   jsonb,
  p_created_by      text DEFAULT ''
) RETURNS text   -- returns journal number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_dep        ar.deposits%ROWTYPE;
  v_jnl_id     text := gen_random_uuid()::text;
  v_jnl_number text;
  v_line       jsonb;
  v_src_type   text;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'accountant') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  IF p_action NOT IN ('Refunded', 'Applied') THEN
    RAISE EXCEPTION 'action must be Refunded or Applied';
  END IF;

  SELECT * INTO v_dep FROM ar.deposits
  WHERE id = p_deposit_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit not found'; END IF;
  IF v_dep.status != 'Held' THEN
    RAISE EXCEPTION 'Deposit is not in Held status (current: %)', v_dep.status;
  END IF;

  v_jnl_number := ar.next_counter(p_workspace_id, 'journal');
  v_src_type   := CASE p_action WHEN 'Refunded' THEN 'deposit_refund' ELSE 'deposit_applied' END;

  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    created_by, created_at
  ) VALUES (
    v_jnl_id, p_workspace_id, v_jnl_number, p_settled_date, p_period,
    v_dep.entity_id, v_dep.property_id,
    p_action || ' deposit for tenant ' || v_dep.tenant_id,
    v_src_type, p_deposit_id, v_dep.currency,
    'INR', 1.0,
    p_created_by, now()
  );

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_journal_lines) LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_jnl_id, p_workspace_id,
      v_line->>'account_code', coalesce(v_line->>'account_name', ''),
      coalesce((v_line->>'debit')::numeric,  0),
      coalesce((v_line->>'credit')::numeric, 0),
      coalesce((v_line->>'txn_amount')::numeric, 0),
      v_line->>'entity_id', v_line->>'property_id',
      v_line->>'tenant_id', v_line->>'invoice_id'
    );
  END LOOP;

  UPDATE ar.deposits SET
    status             = p_action,
    settled_date       = p_settled_date,
    applied_invoice_id = p_applied_invoice,
    journal_ids        = array_append(journal_ids, v_jnl_id)
  WHERE id = p_deposit_id AND workspace_id = p_workspace_id;

  RETURN v_jnl_number;
END;
$$;

-- ── 6. allocate_payment ───────────────────────────────────────────────────────
-- Allocates an existing unallocated payment to one or more invoices.
-- p_allocations: [{invoice_id, amount}]
CREATE OR REPLACE FUNCTION ar.allocate_payment(
  p_workspace_id text,
  p_payment_id   text,
  p_allocations  jsonb,   -- [{invoice_id, amount}]
  p_alloc_date   date,
  p_created_by   text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_pmt         ar.payments%ROWTYPE;
  v_alloc       jsonb;
  v_alloc_total numeric := 0;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'accountant') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  SELECT * INTO v_pmt FROM ar.payments
  WHERE id = p_payment_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    v_alloc_total := v_alloc_total + (v_alloc->>'amount')::numeric;
  END LOOP;

  IF v_alloc_total > v_pmt.unallocated_amount THEN
    RAISE EXCEPTION 'Allocation total (%) exceeds unallocated amount (%)',
      v_alloc_total, v_pmt.unallocated_amount;
  END IF;

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
    INSERT INTO ar.payment_allocations (
      id, workspace_id, payment_id, invoice_id, amount, allocated_date, created_at
    ) VALUES (
      gen_random_uuid()::text, p_workspace_id,
      p_payment_id, v_alloc->>'invoice_id',
      (v_alloc->>'amount')::numeric,
      p_alloc_date, now()
    );
  END LOOP;

  UPDATE ar.payments SET
    unallocated_amount = unallocated_amount - v_alloc_total
  WHERE id = p_payment_id AND workspace_id = p_workspace_id;
END;
$$;

-- ── 7. bring_in ───────────────────────────────────────────────────────────────
-- Opening balance import: writes an 'opening' journal for a tenant's
-- historical AR balance without touching invoice workflow.
CREATE OR REPLACE FUNCTION ar.bring_in(
  p_workspace_id  text,
  p_tenant_id     text,
  p_entity_id     text,
  p_property_id   text,
  p_as_of_date    date,
  p_period        text,
  p_currency      text,
  p_journal_lines jsonb,
  p_description   text DEFAULT 'Opening AR balance',
  p_created_by    text DEFAULT ''
) RETURNS text   -- returns journal number
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_jnl_id     text := gen_random_uuid()::text;
  v_jnl_number text;
  v_line       jsonb;
BEGIN
  IF NOT estatecfo.has_access(p_workspace_id, 'accountant') THEN
    RAISE EXCEPTION 'Insufficient permissions';
  END IF;

  v_jnl_number := ar.next_counter(p_workspace_id, 'journal');

  INSERT INTO ar.journals (
    id, workspace_id, number, date, period,
    entity_id, property_id, description,
    source_type, source_id, currency,
    group_currency, functional_to_group,
    created_by, created_at
  ) VALUES (
    v_jnl_id, p_workspace_id, v_jnl_number, p_as_of_date, p_period,
    p_entity_id, p_property_id, p_description,
    'opening', p_tenant_id, p_currency,
    'INR', 1.0,
    p_created_by, now()
  );

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_journal_lines) LOOP
    INSERT INTO ar.journal_lines (
      id, journal_id, workspace_id,
      account_code, account_name,
      debit, credit, txn_amount,
      entity_id, property_id, tenant_id, invoice_id
    ) VALUES (
      gen_random_uuid()::text, v_jnl_id, p_workspace_id,
      v_line->>'account_code', coalesce(v_line->>'account_name', ''),
      coalesce((v_line->>'debit')::numeric,  0),
      coalesce((v_line->>'credit')::numeric, 0),
      coalesce((v_line->>'txn_amount')::numeric, 0),
      v_line->>'entity_id', v_line->>'property_id',
      v_line->>'tenant_id', v_line->>'invoice_id'
    );
  END LOOP;

  RETURN v_jnl_number;
END;
$$;
