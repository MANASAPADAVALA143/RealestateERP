# Phase 0.5 Security Acceptance Report — RealestateERP / EstateCFO

**Date:** 2026-12-02 (Asia/Calcutta)  
**Scope:** Phase 0.5 security hardening for multi-tenant property + finance ERP  
**Production project:** `realestateerp` (`iajyqqtrnrjrdavuxskh`) — **HOLD, untouched**  
**Rehearsal project:** `estatecfo-rehearsal` (`rvpwagdfubedutmpkysl`)  
**Decision D2:** Invite-only workspace access — **APPROVED** (policy); scripts 05–07 **not DB-verified**

This report distinguishes three evidence classes:

| Class | Meaning |
|---|---|
| **VERIFIED** | Observed against rehearsal DB (SQL harness results) or production read-only preflight |
| **CODE-REVIEWED** | Inspected in SQL scripts / function defs; not yet re-executed end-to-end for this item |
| **OUTSTANDING** | Required before production approval; blocked or not run |

---

## 1. Executive verdict

**Phase 0.5 is partially complete. Production remains HOLD.**

- Hardening of privileges, RLS, and write RPCs (scripts **02** + **03**) is **VERIFIED PASS** on rehearsal.
- Invite-only onboarding, provision/revoke, and membership audit (scripts **05** + **06** + **07**) are **CODE-REVIEWED** and present in repo, but **OUTSTANDING** for rehearsal DB execution.
- Post-revoke JWT / live-session access is **CODE-REVIEWED assumption**, not yet tested.
- Rollback script **04** is **CODE-REVIEWED** only (intentionally not run against production; not rehearsal-executed either).
- Database passwords previously pasted in chat are **compromised** until rotated (**OUTSTANDING**).

**Do not apply 02 or 03 to production until 05–07 lifecycle tests PASS and credentials are rotated.**

---

## 2. VERIFIED — rehearsal results (scripts 02 + 03)

Evidence: SQL role harness run on `estatecfo-rehearsal` as owner, accountant, viewer, unassigned authenticated user, and anon (2026-12-01).

| Control | Result | Evidence class |
|---|---|---|
| Anonymous table/function access | DENIED on all reads, writes, RPCs | VERIFIED |
| Null-workspace rows (read/insert) | DENIED / 0 rows | VERIFIED |
| Cross-workspace isolation (read/insert) | Non-members get 0 rows / RLS deny | VERIFIED |
| Cross-workspace RPC overwrite (`upsert_record`, `post_ar_invoice`) | DENIED `record belongs to a different workspace` | VERIFIED (hole confirmed first, then fixed) |
| Viewer write in `meridian-ventures` | DENIED (read-only) | VERIFIED |
| Viewer write where they are owner (`rehearsal-ws-2`) | OK | VERIFIED |
| Owner / accountant write + invoice/payment/journal/bank RPCs | OK in home workspace | VERIFIED |
| Unbalanced journal | DENIED `22023` | VERIFIED |
| Unassigned authenticated user | 0 rows on records; all writes/RPCs DENIED | VERIFIED |
| Membership self-grant on `public.user_workspaces` | DENIED | VERIFIED |
| `next_sequence` (advisory lock) | OK for writers; DENIED for non-members / viewers | VERIFIED |
| Production preflight (01) | workspaces=1, connectors=7, records=0, memberships=0, auth_users=0; no `on_auth_user_created` | VERIFIED |
| Production signup trigger | Absent | VERIFIED |

### Caveats on verified harness (honest limitations)

| Item | Note |
|---|---|
| W8 self-grant on `estatecfo.user_workspaces` | Failed with `permission denied for schema estatecfo`, not the table-level revoke from script 05. Table revoke from 05 was **not isolated** in that run. |
| R5–R8 (`estatecfo.*` reads) | DENIED because schema is not usable by `authenticated` / not exposed in Data API — expected, not a full RLS policy proof. |
| Scripts 05–07 | Not confirmed applied in the same session as the last harness; invite/audit lifecycle still **OUTSTANDING**. |

---

## 3. CODE-REVIEWED — scripts 05 / 06 / 07

### 05 — Invite-only membership

| Check | Assessment |
|---|---|
| `handle_new_user()` becomes no-op | CODE-REVIEWED OK |
| Drop `on_auth_user_created` (best-effort) | CODE-REVIEWED OK; production already has no trigger (VERIFIED) |
| Revoke direct DML on `estatecfo.user_workspaces` from `anon`/`authenticated` | CODE-REVIEWED OK |
| Rehearsal-only guard | Present |
| New users get no workspace by default | Aligns with D2; **DB lifecycle still OUTSTANDING** |

### 06 — `provision_member` / `revoke_member`

| Check | Assessment |
|---|---|
| `SECURITY DEFINER` + fixed `search_path` | CODE-REVIEWED OK |
| Execute revoked from `public`/`anon`/`authenticated`; granted to `service_role` | CODE-REVIEWED OK — not callable from browser JWT |
| Validates role set and workspace existence | CODE-REVIEWED OK |
| Refuses removing last owner | CODE-REVIEWED OK |
| No browser/admin-role check inside function | By design (SQL Editor / service_role = administrator). Acceptable while `estatecfo` is unexposed. |
| Role change via `ON CONFLICT DO UPDATE` | Covered by audit UPDATE path in 07 (CODE-REVIEWED) |

### 07 — Membership audit + append-only log

| Check | Assessment |
|---|---|
| Trigger on INSERT/UPDATE/DELETE of `estatecfo.user_workspaces` | CODE-REVIEWED OK |
| Writes to deployed `audit_log` columns (`id`,`workspace_id`,`tenant_id`,`at`,`by`,`action`,`target`,`detail`) | Column list VERIFIED on rehearsal; trigger itself **OUTSTANDING** to execute |
| Append-only trigger blocks UPDATE/DELETE | CODE-REVIEWED OK; **DB test OUTSTANDING** |
| Actor = `auth.uid()` or `current_user` | CODE-REVIEWED OK (SQL Editor → `postgres`) |

### SECURITY DEFINER / search_path / execute grants (02 + 03)

| Function | DEFINER | search_path pinned | Execute (intended) |
|---|---|---|---|
| `is_workspace_member` | yes | public,estatecfo,ar,ros,pg_temp | authenticated |
| `can_write_workspace` | yes | same | authenticated, service_role |
| `guarded_upsert_record` | yes | public,pg_temp | service_role only |
| `next_sequence`, write RPCs | yes | pinned | authenticated |
| `has_access` | yes (existing) | pinned | authenticated |
| `provision_member` / `revoke_member` | yes | pinned | service_role only |
| `handle_new_user` / `set_updated_at` | yes | pinned | not granted to authenticated |

Ownership of functions was not re-queried after 05–07 (OUTSTANDING once secret is available). Pre-hardening inventory showed defs under `public` / `estatecfo` as expected.

---

## 4. CODE-REVIEWED — rollback script 04

**Do not run against production without a separate, explicit decision.**

| Behaviour | Assessment |
|---|---|
| Restores pre-hardening function bodies (including broken `next_sequence` FOR UPDATE + aggregate) | CODE-REVIEWED — **reopens known bugs** |
| Restores permissive null-workspace RLS | CODE-REVIEWED — **reopens hole** |
| Re-grants `ALL` on `estatecfo_records` / `user_workspaces` to `anon` + `authenticated` | CODE-REVIEWED — **reopens hole** |
| Re-grants execute on all functions in public/estatecfo/ar to `public`,`anon`,`authenticated` | CODE-REVIEWED — **reopens hole** |
| Drops `can_write_workspace` / `guarded_upsert_record` | CODE-REVIEWED |
| **Does not** reverse 05–07 (provision/revoke/audit triggers, invite-only `handle_new_user`) | CODE-REVIEWED GAP |
| **No** rehearsal/production safety guard | CODE-REVIEWED GAP |
| Data rows not deleted | Documented |

**Conclusion:** 04 is an emergency “restore previous insecure surface” tool for 02+03 only. It is not a full inverse of Phase 0.5 after 05–07. Prefer restore-from-`pg_dump` for a true recovery. Rollback behaviour against a live DB is **OUTSTANDING** (by design not run on production; not rehearsed either).

---

## 5. OUTSTANDING — required before production

### Blocked on `REHEARSAL_DATABASE_URL` Cloud Agent secret

This agent run does **not** have `REHEARSAL_DATABASE_URL` in its environment. Secret was requested via environment setup. After you add it (rehearsal-only URL; password rotated), start a **new** agent run to execute:

1. Apply 05 → 06 → 07 on rehearsal (guards abort if not rehearsal).
2. **Onboarding lifecycle**
   - Authenticated user with no membership → 0 access (partially VERIFIED as “unassigned”).
   - `provision_member(..., 'accountant')` → permitted writes.
   - `revoke_member` → immediate loss of access under same JWT claims.
3. **Improper revoke / self-escalation**
   - `authenticated` cannot call `provision_member` / `revoke_member`.
   - Direct INSERT into `estatecfo.user_workspaces` denied at privilege layer (not only schema USAGE).
   - Last-owner revoke refused.
4. **Audit**
   - Grant / role_change / revoke rows appear in `estatecfo.audit_log`.
   - UPDATE/DELETE on `audit_log` denied for postgres and for `authenticated`.
5. **JWT after revoke**
   - Simulate revoked user with still-valid `request.jwt.claims` → membership-backed policies/RPCs DENIED.  
   - Expectation (CODE-REVIEWED): checks read live `estatecfo.user_workspaces`, so revoke is immediate; must be VERIFIED.
6. Re-run full role harness after 05–07.
7. Inventory function owners + execute grants post-apply.

### Credential hygiene (OUTSTANDING)

- Rotate production and rehearsal database passwords (exposed in chat).
- Do not paste new passwords into chat, prompts, screenshots, or git.

### Production process (HOLD)

Approved sequence when ready (each step separately authorised):

1. Re-run 01 preflight on production.  
2. Approve + run **02 only** → verify grants + app login.  
3. Approve + run **03 only** → smoke test login/save/invoice/workspace.  
4. Approve production variants of **05–07** → provision first owner.  
5. Disable public signup in Supabase Auth; use invitations.  
6. Keep Data API: only `public` + `graphql_public`; auto-expose OFF.

---

## 6. Known residual risks (not closed by Phase 0.5)

| Risk | Status |
|---|---|
| `estatecfo_records` PK is `(store_name, id)` — ids must be globally unique across workspaces | Documented; guarded upsert mitigates overwrite |
| `next_sequence` still keys off digits in `data->>'id'`, not invoice number | Behavioural; not a privilege bug |
| `uw_insert` RLS on `estatecfo.user_workspaces` allows workspace admin to insert any role | Unreachable while schema unexposed + DML revoked; tighten before exposing `estatecfo` |
| `db/migrations/006_ros_anon_read.sql` anon SELECT on `ros` | Schema currently unexposed |
| App `supabaseAdapter` uses `.schema("ar")` (unexposed) | App/API mismatch; separate from RLS hardening |
| Legacy `public.user_workspaces` still exists | Retired later; membership SoT is `estatecfo.user_workspaces` |

---

## 7. Production approval recommendation

| Gate | Status |
|---|---|
| Rehearsal 02 + 03 | **PASS (VERIFIED)** |
| Rehearsal 05 + 06 + 07 + lifecycle + JWT-after-revoke + audit append-only | **FAIL / PENDING (OUTSTANDING)** |
| Rollback understood | **CODE-REVIEWED** (reopens holes; incomplete vs 05–07) |
| Credentials rotated | **OUTSTANDING** |
| **Apply 02/03 to production** | **NO — HOLD** |

---

## 8. Artefacts

| Path | Role |
|---|---|
| `supabase/phase0_5/01_production_preflight.sql` … `07_membership_audit.sql` | Scripts (outside `supabase/migrations/`) |
| `supabase/phase0_5/rehearsal_tests.sql` | Role / isolation harness |
| `supabase/phase0_5/04_rollback.sql` | Emergency restore of pre-02/03 surface |
| `supabase/migrations/004_seed_workspaces.sql` | Deprecated; no auto-owner signup |
| PRs #2, #3 | Merged to `main` as **files only** — did not apply SQL to production |

**Report author:** Cursor Cloud Agent (Phase 0.5)  
**Next action for humans:** Add `REHEARSAL_DATABASE_URL` (rehearsal only, rotated password) + rotate production password → new agent run completes Section 5 tests → update this report’s OUTSTANDING rows to VERIFIED before any production approval.
