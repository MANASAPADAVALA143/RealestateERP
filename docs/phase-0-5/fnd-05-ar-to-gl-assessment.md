# FND-05 — AR → GL Bridge Assessment  
## Read-only assessment · 16 December 2026 (Asia/Calcutta)

**Baseline inspected:** live GitHub `main` @ `298dc40` (FND-04 H1 assessment merged)  
**Mode:** Read-only findings and recommendations  
**Authorised:** Assessment only · **No bridge code · no posting · no schema · no FND-04 impl · no SEC**

Legend: **[Verified]** · **[Risk]** · **[Option]** · **[Recommendation]**

**Locked inputs (do not reopen here):**

| Lock | Source |
|------|--------|
| Bud is canonical legal-entity SoR; MHLP ≠ GNV-RE | FND-03 / 03d |
| H1 hybrid freeze: IndexedDB is active SPA SoR for AR/Fin demo; document bag is **not** GL SoR; cloud AR/Fin out of FND-05 v1 | FND-04 H1 selected 16 Dec 2026 |
| Dual books forbidden without a controlled bridge | `02-financial-source-of-truth.md` |

---

## Executive verdict

AR already posts **balanced subledger journals**. Fin already owns a **separate operational GL**. **No posting bridge exists.** A naive “copy AR account codes into Fin” path would mis-post (Fin `1200` is Prepaid Expenses; AR `1200` is Tenant receivables). Fin journals also **carry no `entityId`**, so MHLP vs BRL books cannot be segregated on the GL today.

**Recommendation:** Adopt **Option G1 — Optional, human-gated, idempotent bridge v1 on the H1 IndexedDB path**, with an explicit AR `AccountKey` → Fin CoA map, Bud-canonical entity stamp, dry-run, and per-entity ops-vs-import mode. Do **not** auto-post, do **not** use the document bag as GL, and do **not** start cloud AR/Fin in v1.

This document does **not** authorise implementation.

> **Update:** G1 was selected as architecture. Scope and acceptance criteria: `fnd-05-scope-and-acceptance.md`. Implementation still unauthorised.

---

## 1. Current state **[Verified]**

### 1.1 AR subledger

| Item | Finding |
|------|---------|
| Writer | `ArService` via `IntegrationService.storage` |
| Journals | `ar_journals`; created immediately on invoice post, receipt, allocation, CN/write-off, deposit, reversal |
| Amounts | Functional currency; AR `makeJournal` asserts balance |
| Entity | Journal carries `entityId` (sample: `MHLP`, `BRL`, `CCL`) |
| Accounts | `ArSettings.accounts` keyed by `AccountKey`; defaults in `ledger.ts` (`1200`, `4000`, `2200`, …) |
| Bank | Default `Operating bank` code `1010` (USD) |
| Entity guard | `requireMappedEntity` default **false** |
| After FND-03d | `MHLP` / `BRL` / `CCL` resolve as Bud canonical ids when product seed has run |

AR is **already a complete subledger**. FND-05 must not change AR ledger maths.

### 1.2 Fin operational GL

| Item | Finding |
|------|---------|
| Writer | `FinService` via `getAdapter()` |
| Journals | `fin_journals`; `createJournal` → Draft; `postJournal` → Posted |
| Types already named | `"AR Invoice"` / `"AR Receipt"` exist on `JournalType` but **no AR caller posts them** |
| Entity | **No `entityId` on `JournalEntry` or Fin lines** |
| Period | `getOpenPeriodForDate` used by AP; **`createJournal` / `postJournal` do not refuse Closed/Locked periods** |
| Control accounts | TB/P&L skip `isControl`; posting itself does not block control accounts |
| Seed CoA | India-oriented (GST, TDS, HDFC); `1100` AR control, `1001` HDFC, `4000` Rental Income |
| Periods | `seedFy2627Periods` Apr 2026–Mar 2027 |

### 1.3 Persistence (H1)

| Path | AR | Fin |
|------|----|-----|
| Demo / no Supabase | IndexedDB (`IntegrationService`) | IndexedDB (`getAdapter`) — same DB name, **separate adapter instances** |
| Cloud configured | Typed `ar.*` adapter (`supabaseAdapter.ts`) · AR stores only | Document bag `estatecfo_records` |

H1 locks FND-05 v1 to the **IndexedDB demo path**. Cloud AR + bag Fin is **out of v1**. The bridge **must not** treat `estatecfo_records` as GL.

### 1.4 What the Phase 0.5 design already said

`04-ar-to-gl-integration.md` still matches intent: queue → map → dry-run → human approve → Fin create+post → audit. Gaps vs live code are in §2.

---

## 2. Gaps that any later implementation must close **[Risk]**

### G-1 — Chart-of-accounts collision

AR default codes and Fin seed codes **reuse the same numbers for different accounts**:

| Code | AR meaning | Fin seed meaning |
|------|------------|------------------|
| `1200` | Tenant receivables | Prepaid Expenses |
| `2200` | Security deposits held | GST Payable |
| `4000` | Rental revenue | Rental Income (close, not identical) |
| `4010` | CAM recoveries | *(missing; Fin CAM is `4100`)* |
| `4040` | Parking | *(missing; Fin parking is `4200`)* |
| `4100` | Late payment charges | Common Area Maintenance Charges |
| `6900` / `7900` / `3990` / `2150` | Bad debt / FX / opening / unapplied | **Missing** on Fin seed |
| `1010` | AR operating bank | **Missing**; Fin cash child is `1001` HDFC |

**Rule:** map by AR `AccountKey` (and bank name/code), never by assuming equal codes.

### G-2 — No legal entity on Fin journals

Design 04 requires Fin posts to carry the canonical entity id. Live Fin GL is workspace-scoped only. Without an entity stamp (new field or an equivalent audited bridge link used by EI), MHLP and BRL revenue would mix in Fin TB.

### G-3 — Period control is weaker on Fin than the design

AR locks periods on the AR book. Fin `postJournal` does not check Open status. A bridge that only calls existing `postJournal` can post into a Closed Fin period.

### G-4 — Adapter fracture

AR and Fin do not share one `StorageAdapter` factory. Demo IDB still works if both open `estatecfo-integrations`. Cloud mode splits AR (`ar.*`) from Fin (document bag). FND-05 v1 must **refuse** cloud/bag posting.

### G-5 — Dual-count in EI

Analytics reads `ar_invoices` and `fin_journals` independently. If the bridge posts AR revenue into Fin **and** EI still adds AR invoices, revenue doubles. Ops-ledger vs import-ledger mode per legal entity is mandatory (design 04 §6).

### G-6 — Currency / CoA culture

AR demo is USD/EUR Meridian. Fin seed CoA and FY periods are India/INR. Bridge posts **functional** amounts; group-currency reporting stays analytics. Do not convert AR journals into INR inside the bridge.

### G-7 — `requireMappedEntity` is off

AR can still post `entityId` strings that Bud has not resolved. Bridge v1 should **require** Bud resolve (canonical or approved alias) even if AR UI guard stays optional.

---

## 3. Options

### Option G1 — Optional human-gated bridge v1 on H1 IndexedDB **[Recommendation]**

**What**

1. Bridge **off by default**.  
2. Candidate queue of posted `ar_journals` (workspace-scoped).  
3. Explicit map: AR `AccountKey` + bank → Fin account **code** (operator-approved; no silent seed equality).  
4. Dry-run Fin journal (balanced, functional amounts, propertyId on lines).  
5. Human approve → `FinService.createJournal` + `postJournal` (or a period-safe wrapper).  
6. Idempotency: `workspaceId + arJournalId` → at most one successful Fin journal.  
7. Entity: resolve via Bud; refuse unmapped/ambiguous; stamp canonical id on the bridge audit (and on Fin journal if a field is added under later impl).  
8. Persist only on **H1 IndexedDB** for v1. Refuse document-bag Fin and cloud `ar.*`.  
9. Per legal entity: **ops-ledger** (bridge on) vs **import-ledger** (bridge off).  
10. No agent approve/post.

**Pros:** Matches design 04; respects H1; keeps AR maths; human control; unblocks later EI.  
**Cons:** Needs a real account map (cannot reuse AR codes); Fin entity stamp is a schema/field decision; Fin period check must be added on the bridge path.

### Option G2 — Auto-post every AR journal into Fin

**What:** On AR post, immediately create+post Fin journal.

**Pros:** Fewer clicks.  
**Cons:** No dry-run; CoA collision risk; dual-count; hard to unwind; agents could trigger if AR APIs are exposed. **Not recommended.**

### Option G3 — Bridge remains off (import-ledger / subledger-only)

**What:** Keep AR and Fin disconnected. Document EI mode: AR open items + CDM imported GL; Fin used for AP/manual only.

**Pros:** Zero posting risk; honest if EstateCFO is not the ops GL.  
**Cons:** Fin TB never includes AR activity; “ops ledger” product story stays incomplete.

Viable **business** choice if customers keep GL in QuickBooks/Excel. Does not replace a later G1 if ops-ledger mode is required.

### Option G4 — Cloud-first AR `ar.*` → typed Fin

**What:** Implement the bridge on cloud schemas first.

**Pros:** Closer to multi-device future.  
**Cons:** Violates H1 (cloud AR/Fin out of FND-05 v1); Fin has **no** typed schema; SEC HOLD; bag must not be GL. **Not recommended for v1.**

---

## 4. Impact if G1 is later implemented (gated)

| Area | Impact | Rewrite AR history? |
|------|--------|---------------------|
| AR ledger | Unchanged maths; optional enqueue after post | No |
| Fin GL | New posted journals from approved bridge; needs entity stamp + map | No AR rewrite |
| CoA | Operator map; may add missing Fin accounts (bad debt, FX, deposits child, bank) | No silent code remap |
| EI | Must declare ops vs import mode per entity | Analytics only |
| Persistence | IDB only in v1 | No bag GL |
| Cloud / SEC | Out of v1 | Separate |

**Still forbidden without separate approval:** auto-post · document-bag GL · cloud cutover · historical AR `entityId` rewrite · MHLP→GNV-RE · agent post.

---

## 5. Compatibility

| Concern | Under G1 + H1 |
|---------|----------------|
| FND-03d | Meridian codes resolve in Bud; bridge uses canonical id, not a GNV alias |
| FND-04 H1 | IDB ArService + FinService; bag is not GL |
| Consolidation | Requires Fin entity stamp; otherwise GL cannot split MHLP / BRL / GNV |
| SEC | Unchanged HOLD; v1 does not expose `ar.*` |
| FND-06 | Should follow G1 mode flags so EI does not double-count |

---

## 6. Decision table (assessment exit)

| Matter | Finding | Needs business approval | Needs technical approval | Impl authorised? |
|--------|---------|-------------------------|--------------------------|------------------|
| Dual books today | Confirmed | Aware | — | — |
| Code-equality AR→Fin map | **Unsafe** | — | Yes (forbid) | **No** |
| Fin journal `entityId` | Missing | Confirm need | Yes | **No** |
| **Option G1 gated IDB bridge** | **Recommended** | **Yes** | Yes | **No** until you say |
| Option G2 auto-post | Not recommended | Yes | Yes | **No** |
| Option G3 bridge off | Viable if import-ledger | Yes | Yes | **No** |
| Option G4 cloud-first | Violates H1 / SEC | Yes | Yes | **No** |
| Document bag as GL | Forbidden by H1 | — | — | **No** |
| FND-05 implementation | After G1 (or G3) choice | Yes | Yes | **No** |
| SEC / cloud Fin | Separate | Security owner | DBA | **No** |

---

## 7. Recommended sequence

1. **Accept or reject Option G1** (or choose G3 if the product is import-ledger only).  
2. If G1 accepted → authorise **FND-05 implementation** under a new phrase (IDB bridge, map, dry-run, approve, tests).  
3. FND-06 EI reads honour ops vs import mode.  
4. SEC and Cloud Persistence Programme remain separate.

Do not implement G1, G2, or G4 from this assessment.

---

## 8. Immediate ask

Please choose one:

1. **Approve Option G1** for a future FND-05 **implementation** authorisation.  
2. **Approve Option G3** (keep bridge off; document import-ledger mode).  
3. **Request deeper analysis** (e.g. Fin entity-stamp design only, or CoA map catalogue).

This document itself does **not** authorise code, posting, or schema.

---

## Files inspected (non-exhaustive)

`04-ar-to-gl-integration.md` · `02-financial-source-of-truth.md` · `fnd-04-persistence-adr-assessment.md` · `ar/engine/ledger.ts` / `types.ts` · `ar/service/arService.ts` / `sample.ts` · `ar/ui/hooks.ts` · `fin/finService.ts` / `types.ts` · `integrations/ui/hooks.ts` · `lib/serviceAdapter.ts` · `storage.ts` / `supabaseAdapter.ts` · `analytics/hooks.ts` · FND-03d report
