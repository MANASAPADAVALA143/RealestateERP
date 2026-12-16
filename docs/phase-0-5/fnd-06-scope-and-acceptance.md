# FND-06 — Scope & Acceptance Criteria (E1)  
## Docs only · 16 December 2026 (Asia/Calcutta)

**Authorisation for this document:** `authorised` after E1 selection, limited to scope and acceptance criteria  
**Architecture locks:** FND-04 **H1** · FND-05 **G1** (bridge **OFF** by default) · FND-06 **E1**  
**This document does not authorise implementation.** No KPI code, dashboard rewrite, bridge change, AR history rewrite, SEC apply, or cloud cutover.

---

## 1. Purpose

Define the implementation boundary, reader rules, failure handling, test cases, and release gates for a later FND-06 coding slice. Coding starts only after a separate phrase such as `FND-06 implementation authorised`.

E1: one mode-aware read layer for the executive surfaces named below. Open AR stays on ArService. Revenue follows each legal entity’s ledger mode. A missing required source shows **incomplete**, never a fabricated zero.

---

## 2. Locked rules (do not reopen)

| Control | Decision |
|---------|----------|
| Open AR, ageing, collections | **ArService only**. Outstanding is the computed balance, not `ArInvoice.total` and not a missing `amountDue` field |
| Revenue | Follows the legal entity’s ledger mode |
| Missing mode row | **`import-ledger`** |
| Double count | Do not add AR billed revenue to Fin or CDM revenue for the same entity |
| Fin entity split | Attribute by canonical `JournalEntry.entityId`. Do not guess MHLP onto GNV-RE |
| Missing required source | Display **incomplete**. A successful read of an available empty book may show zero, labelled with source and as-of |
| Demo pages | Remain sample. CEO Agarwal KPIs get an explicit sample-data banner |
| Bridge | Read entity modes only. Do not enable, map, approve, or post. Default remains **OFF** |
| Persistence | H1 IndexedDB (Memory allowed in tests) |
| AR history | No rewrite of stored AR `entityId`, invoices, receipts, or journal lines |
| Car Rental OS | Out of scope |

### 2.1 Revenue by mode

| Entity mode | Revenue / NOI source | Forbidden |
|-------------|----------------------|-----------|
| `import-ledger` | Published CDM income statement for that canonical entity | Fin P&L for that entity; AR billed revenue; a fallback to AR billed when CDM is unpublished |
| `ops-ledger` | Fin posted P&L whose journal `entityId` equals the canonical entity, including bridged journals | Adding AR billed or collected revenue on top |
| No mode row | Same as `import-ledger` | Treating the entity as `ops-ledger` |

Open AR on both modes stays on ArService. A collections KPI from ArService must be labelled operational. A GL cash KPI, if shown, must be labelled Fin and must not be added to AR collections.

---

## 3. In scope (when implementation is later authorised)

### 3.1 Surfaces

| Surface | Path | Required behaviour |
|---------|------|--------------------|
| Executive dashboard | `/rental-os/analytics` | Replace raw-store KPI reads with the E1 read layer. Show source, currency, as-of, and completeness on each money KPI |
| AR ageing | `/rental-os/analytics/ar-aging` | Ageing from ArService computed outstanding and `dueDate`. CSV amount column uses the displayed currency |
| Revenue vs expense trend | `/rental-os/analytics/revenue-trend` | Monthly revenue and expense from the mode rule in §2.1. Do not read journal line `accountType` |
| Occupancy | `/rental-os/analytics/occupancy` | Active lease when `ArLease.status === "Active"` and `end` is on or after as-of. Unit key is `entityId + propertyId + unit` |
| Maintenance cost | `/rental-os/analytics/maint-cost` | Keep OpsService / `ops_costs` as owner. Add source, currency, as-of, and incomplete when the store cannot be read |
| Overdue AR alerts | `/rental-os/alerts`, rule `overdue_ar_invoice` | Fire when ArService outstanding is greater than zero and `dueDate` is before the scan date. Amount in the message uses the invoice currency |
| Entity attribution | EI Fin revenue, and Bud consolidation `byEntity` when that read splits entities | Use canonical journal `entityId`. Unattributed stays unattributed |
| CEO banner | `/` | Agarwal `demoData` KPI cards carry a visible **sample data** banner. Live `ArGroupSummary` maths stay unchanged |

Executive KPIs included on `/rental-os/analytics`:

| KPI | Owner after E1 |
|-----|----------------|
| Open AR, overdue AR | ArService |
| Rent collected | ArService collections, converted with the payment’s `fx.rateToGroup`, labelled operational and shown in AR group currency |
| Net income | Mode rule in §2.1. Fin figures use chart-of-accounts type, the same classification `FinService.getPnL` already uses |
| AP liability | FinService `amountDue` on Approved and Partially Paid vendor invoices |
| Occupancy | ArService leases, fields `unit` and `end` |
| Open work orders | OpsService. Count statuses that exist on `WorkOrderStatus`. Do not require a status named `Open` |
| Pending POs | OpsService `Draft` and `Approved` |
| Maintenance | OpsService costs |

Workspace: readers use the workspace already passed into the rental-os analytics and alert scan. They must not read another workspace’s AR, Fin, CDM, or mode rows. Replacing the demo tenant default is FND-02 and is not this slice.

### 3.2 Read-layer rules

| Item | Scope |
|------|--------|
| Entity mode | Read `bridge_entity_modes`. Missing row ⇒ `import-ledger`. Readers do not write mode rows |
| Canonical entity | Revenue and entity P&L use Bud canonical ids already stored on AR and on bridged Fin journals. MHLP stays MHLP |
| Unattributed Fin journals | A posted Fin journal with no `entityId` is excluded from an entity P&L and reported as unattributed. It is not assigned by property name or by the static rental-os `PROP-*` catalogue |
| Consolidation fallback | `computeConsolidation` may keep a property-catalogue lookup only for a journal that has no `entityId` **and** whose `propertyId` is in that catalogue. A Meridian sample property (`MER-1790`, `P001`, `P002`) must not resolve to `GNV-RE`, `GNV-PROP`, or `GNV-INFRA` |
| Currency | Display the currency of the figure. Do not format a USD AR group amount as INR |
| Completeness | Each in-scope KPI returns `complete` with a number, or `incomplete` with a reason. UI shows incomplete text, not `0` or `0%`, when the required source is missing or the read fails |
| Empty available source | After a successful read, an empty AR book may show zero open AR with source and as-of. An unpublished CDM income statement is **incomplete** for an `import-ledger` revenue KPI, even if AR invoices exist |
| Workspace rollup | A workspace revenue total includes each entity once, from that entity’s mode source. If any included entity’s revenue is incomplete, the workspace revenue total is incomplete |
| Mixed modes | The revenue trend may show per-entity series. It must not add an `ops-ledger` Fin series to an `import-ledger` CDM series and call the sum one book without the mode label |
| Agent tools | In-scope readers are SoR-backed. Demo routes stay excluded from future agent tools. This slice does not build the agent registry |

### 3.3 Tests (must exist before release)

See §6. Tests run on Memory or IndexedDB adapters only.

---

## 4. Out of scope (even after a later implementation authorisation)

| Exclusion | Reason |
|-----------|--------|
| AR invoice, receipt, allocation, or ageing maths changes | Locked. Readers call existing ArService results |
| Bridge enable, map, dry-run, approve, or post | FND-05. Bridge stays OFF by default |
| Writing `bridge_entity_modes` | FND-06 reads modes only |
| Cloud EI, document-bag GL, Supabase cutover | H1 |
| SEC apply | HOLD |
| Historical AR, CDM, or Fin `entityId` rewrites | Forbidden |
| MHLP → GNV-RE or any silent cross-portfolio alias | Locked |
| Wholesale rebuild of `/cash`, `/statements`, `/companies`, `/estate/*`, `/receivables`, or Gnanova demo pages | E5 rejected for this slice |
| Replacing CEO Agarwal figures with live books | Banner only on `/` |
| Sidebar `lib/demoData` alert badge | Outside the named alert rule |
| Vacant-unit, occupancy-threshold, lease-expiry, and other non-overdue-AR alert rules | Not in the authorised alert scope. Known residual: vacant-unit and occupancy alerts still read `unitId` |
| ROS seed migration | Not FND-06 |
| Car Rental OS | Frozen |
| Changing FND-05 bridge defaults or account maps | Separate lock |

Residual demo pages stay presentation-only. They must not become inputs to the in-scope KPI readers.

---

## 5. Failure handling

| Condition | Required behaviour | Writes AR, Fin, or bridge? |
|-----------|--------------------|----------------------------|
| AR book read fails | Open AR, ageing, collections, occupancy: **incomplete** | No |
| AR book read succeeds and is empty | Zero open AR allowed, with source and as-of. Ageing buckets empty | No |
| Invoice posted, outstanding computed > 0 | Included in open AR. Included in overdue AR when `dueDate` is before as-of | No |
| Invoice fully collected | Excluded from open AR | No |
| Entity mode missing | Treat as `import-ledger` | No |
| `import-ledger` and CDM income statement unpublished | Revenue / trend for that entity: **incomplete**. Do not substitute AR billed or Fin P&L | No |
| `ops-ledger` and Fin journals unreadable | Revenue for that entity: **incomplete** | No |
| `ops-ledger` and Fin readable, no posted activity for that entity in range | Zero allowed, labelled Fin, entity, currency, as-of | No |
| Fin journal missing `entityId` | Excluded from entity P&L; shown as unattributed | No |
| CDM or Fin figure would be added to AR billed revenue | Reader refuses the combined number | No |
| Mode store unreadable | Revenue KPIs **incomplete**. Do not assume `ops-ledger` | No |
| Ops cost store unreadable | Maintenance KPI **incomplete** | No |
| Overdue rule cannot compute outstanding | Do not emit a zero-amount overdue alert. Leave the rule silent only if the AR read failed; surface the scan failure | No |
| Workspace B | Must not display workspace A KPIs, alerts, or entity modes | No |
| CEO page | Sample banner visible on Agarwal KPI cards. AR panel unchanged | No |

---

## 6. Acceptance criteria (future implementation)

All items start **unchecked**. They become the coding-slice exit test.

### 6.1 Ownership and modes

- [ ] **AC-01** Open AR, overdue AR, and AR ageing equal ArService computed outstanding for the same workspace and as-of. They do not use `amountDue`, `totalAmount`, or raw `total` as the open balance.
- [ ] **AC-02** A fully collected posted invoice is absent from open AR and from ageing.
- [ ] **AC-03** Rent collected equals ArService group-currency collections for posted receipts. The executive card shows that group currency.
- [ ] **AC-04** Missing `bridge_entity_modes` row is read as `import-ledger`.
- [ ] **AC-05** `import-ledger` revenue uses the published CDM income statement for that canonical entity and does not add AR billed revenue or Fin P&L.
- [ ] **AC-06** `ops-ledger` revenue uses Fin posted P&L for that canonical `entityId`, including a bridged journal, and does not add AR billed revenue.
- [ ] **AC-07** Unpublished CDM income statement makes `import-ledger` revenue **incomplete**, not zero and not an AR fallback.
- [ ] **AC-08** A failed required read shows **incomplete**. A successful read of an available empty operational book may show zero with source and as-of.

### 6.2 Executive surfaces

- [ ] **AC-09** `/rental-os/analytics` open AR, overdue AR, rent collected, net income, AP liability, and occupancy are no longer the fabricated zeros produced by the current raw-field readers when the Meridian sample book is loaded.
- [ ] **AC-10** AP liability equals the sum of Fin `amountDue` for Approved and Partially Paid vendor invoices.
- [ ] **AC-11** Occupancy counts `ArLease.unit` and treats a lease as current when `status === "Active"` and `end` is on or after as-of. The same unit code on two properties counts as two units.
- [ ] **AC-12** Revenue trend classifies Fin lines by chart-of-accounts type. It does not depend on journal line `accountType`.
- [ ] **AC-13** Each in-scope money KPI and the four analytics pages show source, currency, as-of, and completeness.
- [ ] **AC-14** Maintenance cost still reads Ops costs. An unreadable ops store shows incomplete. A readable store shows the category total in the labelled currency.
- [ ] **AC-15** Open work orders count only statuses defined on `WorkOrderStatus`.
- [ ] **AC-16** In-scope analytics readers do not import `lib/demoData`, `lib/commandData`, `estate/lib/demoData`, or `realestate/data` as a KPI source.

### 6.3 Alerts, attribution, banner

- [ ] **AC-17** Overdue AR alert fires for a posted sample invoice whose ArService outstanding is greater than zero and whose `dueDate` is before the scan date. The message amount is that outstanding amount, in the invoice currency.
- [ ] **AC-18** Overdue AR alert does not fire for a fully collected invoice.
- [ ] **AC-19** Entity P&L and consolidation `byEntity` attribute a journal that has `entityId = MHLP` to MHLP. They do not attribute it to GNV-RE.
- [ ] **AC-20** A posted Fin journal with no `entityId` is unattributed. It is not assigned by property-name match.
- [ ] **AC-21** `/` shows a visible sample-data banner on the Agarwal KPI cards. `ArGroupSummary` figures for the same AR book are unchanged.
- [ ] **AC-22** Readers do not create Fin journals, do not change bridge settings or entity modes, and do not rewrite AR records.

### 6.4 Isolation and regression

- [ ] **AC-23** Workspace isolation: KPIs and overdue alerts for workspace A do not include workspace B records.
- [ ] **AC-24** Cloud or document-bag adapters are not used as the EI source of truth. IndexedDB, and Memory in tests, are the read path.
- [ ] **AC-25** Existing AR, Fin, FND-03, FND-03d, and FND-05 tests still pass. Bridge default remains off.
- [ ] **AC-26** `tsc --noEmit` and `npm test` pass.
- [ ] **AC-27** Implementation report lists each in-scope KPI’s owner, the mode rule, and confirmation that demo pages outside `/` were not rebuilt.

---

## 7. Release gates (implementation PR)

1. Separate authorisation: **FND-06 implementation authorised**.  
2. All AC-01…AC-27 checked in the implementation report.  
3. Bridge still defaults **off**. No bridge posting change.  
4. No AR maths change, no historical entity rewrite, no SEC apply, no cloud cutover.  
5. CEO change is the sample-data banner only.  
6. CI green. Browser check of `/rental-os/analytics`, the four analytics pages, `/rental-os/alerts`, and `/` on the local IndexedDB sample book.  
7. Docs-only claims are insufficient for an implementation PR.

---

## 8. Suggested implementation slices (not authorised)

If later authorised, prefer one PR unless size forces a split:

| Slice | Contents |
|-------|----------|
| **06-a** | Read layer, mode resolution, ArService AR/occupancy/collections, Fin AP and CoA P&L, CDM revenue, completeness metadata, tests AC-01…AC-08 and AC-23…AC-24 |
| **06-b** | Executive dashboard and four analytics pages, overdue AR alerts, entity attribution, CEO banner, tests AC-09…AC-22 and AC-25…AC-27 |

A single slice is acceptable if all AC items land together.

---

## 9. Immediate ask

This document locks **scope and acceptance** only.

To start coding, send a **separate** phrase, for example:

`FND-06 implementation authorised`

Until then: no KPI code, bridge stays OFF, AR history unchanged, SEC HOLD.

---

## References

`fnd-06-ei-read-assessment.md` · `02-financial-source-of-truth.md` · `04-ar-to-gl-integration.md` · `fnd-05-implementation-report.md` · live `src/analytics/hooks.ts` · `src/ar/engine/analytics.ts` · `src/alerts/alertEngine.ts` · `src/bud/consolidationEngine.ts` · `src/pages/DashboardPage.tsx` (baseline `72f6814`)
