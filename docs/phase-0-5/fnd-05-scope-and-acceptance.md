# FND-05 — Scope & Acceptance Criteria (G1)  
## Docs only · 16 December 2026 (Asia/Calcutta)

**Authorisation for this document:** `FND-05 scope and acceptance criteria authorised`  
**Architecture locks:** FND-04 **H1** · FND-05 **G1** · Bud canonical entities (FND-03d)  
**This document does not authorise implementation.** Bridge remains **OFF**. No code, schema apply, posting, or deployment.

> **Update:** Implementation was later authorised separately. See `fnd-05-implementation-report.md`. Product default remains bridge **OFF**. Local demo uses IndexedDB when Supabase env values are placeholders, so the operator page can load without a cloud cutover.

---

## 1. Purpose

Define the **implementation boundary**, **failure handling**, **test cases**, and **release gates** for a later FND-05 coding slice. Coding starts only after a separate phrase such as `FND-05 implementation authorised`.

---

## 2. Locked architecture (do not reopen)

| Control | Decision |
|---------|----------|
| Default | Bridge **OFF** |
| Source | Posted AR journals (`ar_journals`) only |
| Mapping | Explicit AR `AccountKey` + bank → Fin CoA code (never code-equality) |
| Validation | Balanced dry-run in **functional** currency |
| Entity | Bud canonical resolve; reject unmapped / ambiguous |
| Approval | Human operator only |
| Posting | Idempotent: ≤1 successful Fin journal per `workspaceId + arJournalId` |
| Period | Period-safe wrapper required (`FinService.postJournal` alone is insufficient) |
| Persistence | H1 IndexedDB only |
| Cloud / document bag | **Refuse** |
| AI agent posting | Forbidden |
| AR history | No rewrite of stored AR `entityId` or AR journal lines |
| Per entity | `ops-ledger` (bridge eligible) vs `import-ledger` (bridge off) — G3 remains available per entity |

---

## 3. In scope (when implementation is later authorised)

### 3.1 Services & data (IndexedDB)

| Item | Scope |
|------|--------|
| Bridge setting | Workspace flag, default **false** (bridge off) |
| Entity mode | Per **canonical** Bud entity id: `ops-ledger` \| `import-ledger`. Default `import-ledger` (safe / G3) |
| Account map | Workspace rows: AR key (`AccountKey` or `bank:<name or code>`) → Fin `accountCode`. Human-approved. Incomplete map blocks post |
| Candidate queue | Posted AR journals not yet successfully bridged |
| Dry-run | Build Fin journal preview; do not write Fin |
| Approve + post | Human approve → Fin `createJournal` + period-safe post |
| Idempotency link | `workspaceId + arJournalId` → `finJournalId`, status, line hash, user, timestamps |
| Fin `entityId` | **Required** on bridged Fin journals (new field on `JournalEntry`). Manual Fin journals may leave it unset |
| Missing Fin CoA | Bridge **does not** silently create accounts. Operator adds Fin CoA first; map then points at existing codes |
| Control accounts | Refuse post if mapped Fin account `isControl === true` |
| Reversals | AR `reversal` journals enqueue like any other posted AR journal; approve posts a Fin reversal (or reversing journal) linked to the original bridge row |
| Persistence refuse | If either AR or Fin adapter is not IndexedDB (or in-memory test adapter), bridge approve/post **throws** |
| UI | Operator screens: bridge on/off, entity modes, account map, queue, dry-run, approve. No agent UI |

AR ledger maths, invoice/receipt flows, and historical AR rows stay unchanged. After AR post, the bridge may **enqueue** only; it must not auto-approve or auto-post to Fin.

### 3.2 Suggested proposed Fin map targets (not auto-seeded)

Operators map explicitly. Illustrative targets only — **not** a silent default map:

| AR key / bank | Illustrative Fin target | Notes |
|---------------|-------------------------|--------|
| receivables | new non-control AR child (not Fin `1200` Prepaid; not control `1100` unless policy allows) | Collision |
| deposits | Fin `2100` Security Deposits (Received) | AR `2200` collides with GST |
| unapplied | Fin `2400` Advance Rent Received **or** new code | Operator choice |
| base_rent | Fin `4000` | Close meaning; still mapped explicitly |
| cam / parking / late_fee / … | Fin `4100` / `4200` / `4300` / … | AR codes differ |
| bad_debt / fx / opening | new Fin accounts | Missing on Fin seed |
| bank `1010` | Fin cash child (not control `1000`) | AR `1010` missing on Fin seed |

### 3.3 Tests (must exist before release)

See §6. Tests run on Memory/IndexedDB adapters only.

---

## 4. Out of scope (even after a later implementation authorisation)

| Exclusion | Reason |
|-----------|--------|
| Auto-post on AR invoice/receipt (G2) | Rejected architecture |
| Cloud `ar.*` or document-bag Fin posting | H1 / G4 |
| Production Postgres migrations / SEC expose | SEC HOLD |
| FND-06 KPI formula rewrite | Separate slice; FND-05 only **stores** entity mode + documents it |
| Changing AR ledger maths | Design 04 |
| Historical AR/CDM `entityId` rewrite | Forbidden |
| MHLP → GNV-RE or any silent cross-portfolio alias | Locked |
| Agent approve/post | Forbidden |
| Car Rental OS | Out of foundation |
| Dual-write IDB ↔ cloud | H1 |
| Treating `estatecfo_records` as GL | H1 |

---

## 5. Failure handling

| Condition | Required behaviour | Fin write? |
|-----------|--------------------|------------|
| Bridge setting off | Queue may be hidden/empty; approve/post refused | No |
| Entity mode `import-ledger` | Candidate blocked with clear reason | No |
| Bud unmapped / ambiguous | Candidate blocked | No |
| Map missing for any line key or bank | Dry-run and post refused | No |
| Mapped Fin account missing or inactive | Refused | No |
| Mapped Fin account is control | Refused | No |
| Dry-run unbalanced | Refused | No |
| No Open Fin period for AR journal date | Refused with clear error | No |
| Period Closed or Locked | Refused | No |
| Adapter not IDB / memory | Refused (cloud/bag) | No |
| Same AR journal already linked Posted | Return existing link; **no** second Fin journal | No new journal |
| Fin create succeeds, post fails | Link status `needs_repair`; Fin stays Draft; no invented balancing lines | Draft only |
| AR reversal after successful bridge | New candidate; original link retained; reverse only after human approve | Only after approve |
| Workspace B | Must not see or post workspace A queue/map/links | — |

---

## 6. Acceptance criteria (future implementation)

All items start **unchecked**. They become the coding-slice exit test.

### 6.1 Controls

- [ ] **AC-01** Bridge setting defaults **off**; with off, approve/post cannot create Fin journals.
- [ ] **AC-02** New canonical entities default to **`import-ledger`**; `ops-ledger` is an explicit operator choice.
- [ ] **AC-03** No agent/API path can approve or post a bridge candidate.
- [ ] **AC-04** AR stored `entityId` and AR journal lines are unchanged after bridge operations.

### 6.2 Mapping & dry-run

- [ ] **AC-05** Code-equality is never used as the map (AR `1200` does **not** post to Fin `1200`).
- [ ] **AC-06** Unmapped `AccountKey` or bank refuses dry-run and post.
- [ ] **AC-07** Dry-run is balanced, uses AR **functional** amounts, and does not write Fin.
- [ ] **AC-08** Map to a missing, inactive, or control Fin account refuses post.

### 6.3 Entity, period, persistence

- [ ] **AC-09** Unmapped or ambiguous Bud entity refuses post; resolved post stamps **canonical** Fin `entityId` (MHLP stays MHLP, never GNV-RE).
- [ ] **AC-10** Closed / Locked / missing Open Fin period refuses post with a clear error.
- [ ] **AC-11** Cloud/document-bag adapters refuse bridge post; IndexedDB (and Memory in tests) allowed.
- [ ] **AC-12** Workspace isolation: map, queue, and links in A are invisible in B.

### 6.4 Posting & repair

- [ ] **AC-13** Posting the same AR journal twice yields **one** Fin journal (idempotent).
- [ ] **AC-14** Successful post writes audit: `arJournalId`, `finJournalId`, line hash, user, timestamps.
- [ ] **AC-15** Partial Fin create without post leaves Draft + `needs_repair`; retry does not create a second Fin journal.
- [ ] **AC-16** AR reversal candidate, after approve, produces a Fin reversal linked to the original bridge row.
- [ ] **AC-17** `import-ledger` entity never posts even if the workspace bridge flag is on.

### 6.5 Documentation & regression

- [ ] **AC-18** Implementation report states per-entity ops vs import mode and that FND-06 must honour it.
- [ ] **AC-19** Existing AR, Fin, FND-03, and FND-03d tests still pass.
- [ ] **AC-20** `tsc --noEmit` and `npm test` pass.

---

## 7. Release gates (implementation PR)

1. Separate authorisation: **FND-05 implementation authorised**.  
2. All AC-01…AC-20 checked in the implementation report.  
3. Bridge still **defaults off** in product settings.  
4. No production migration, no SEC apply, no cloud cutover.  
5. No FND-06 KPI change in the same PR unless separately authorised.  
6. CI green; docs-only claims are insufficient.

---

## 8. Suggested implementation slices (not authorised)

If later authorised, prefer one PR unless size forces a split:

| Slice | Contents |
|-------|----------|
| **05-a** | Types, IDB stores, map/mode/settings, dry-run, refuse rules, tests AC-01…AC-12 |
| **05-b** | Approve/post, idempotency, repair, reversal, Fin `entityId`, UI, tests AC-13…AC-20 |

A single slice is acceptable if all AC items land together.

---

## 9. Immediate ask

This document locks **scope and acceptance** only.

To start coding, send a **separate** phrase, for example:

`FND-05 implementation authorised`

Until then: bridge stays OFF; no code.

---

## References

`fnd-05-ar-to-gl-assessment.md` · `04-ar-to-gl-integration.md` · `fnd-04-persistence-adr-assessment.md` · `02-financial-source-of-truth.md` · live `ArService` / `FinService` / `StorageAdapter` (baseline `c7dab20`)
