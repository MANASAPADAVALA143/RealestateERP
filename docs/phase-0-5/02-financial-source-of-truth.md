# Phase 0.5.2 — Financial Source-of-Truth Architecture  
## Design only · 14 December 2026 (Asia/Calcutta)

---

## 1. Principle

**One fact, one owner.** Consolidation and agents **read and aggregate**; they do not invent a second book of record.

External accounting (QuickBooks, Excel TB/GL exports, ERP files) remain **source systems**. EstateCFO is an **intelligence and operational overlay**, not a replacement GL for those systems.

---

## 2. SoR map (target)

| Domain | Operational SoR (writes) | Analytical / import SoR | Presentation-only (must not drive agents) |
|--------|--------------------------|-------------------------|-------------------------------------------|
| Property / Building / Unit | **RosService** (`ros_*` IDB → future `ros.*`) | CDM `property_master` | Group/Realestate demo pages |
| Tenants / Leases / AR invoices / receipts | **ArService** / AR book | CDM AR categories (import assist) | — |
| AP / CoA / Journals / Periods / Bank recon (ops) | **FinService** (`fin_*`) | CDM GL/TB/statements (imported) | — |
| Budgets / forecasts / IC / consol | **BudService** | CDM budget_vs_actual | — |
| Ops WO / vendors / facilities assets | **OpsService** | — | — |
| Imported accounting packs | Publish into **CDM** (`StoredRecord` / import jobs) | **CDM is SoR for imported facts** | — |
| Loans / insurance / fixed assets (finance) | *Future dedicated services or CDM-only until built* | CDM `loan_register`, `fixed_assets` | `lib/demoData` pages |
| Estate IFRS / fund UI | — | — | `estate/lib/demoData` |
| Car Rental OS | Isolated CRO store | — | **Frozen / out of scope** |

---

## 3. Conflict rules

| Situation | Rule |
|-----------|------|
| CDM GL vs Fin journals disagree | Both retained; EI shows **source + freshness**; reconciliation report required; **no silent overwrite** of Fin posts from CDM |
| CDM AR open items vs ArService | ArService wins for operational collections; CDM used for imported ageing packs until mapped |
| demoData KPI vs any SoR | Banner “sample data”; excluded from agent tools |
| RosService UUID masters vs seed PROP-* | Per W2-P3 coexistence design; no name merge |

---

## 4. Lineage (mandatory on analytical paths)

Every published CDM row and every future EI KPI must expose:

`source system · source record id · import/sync batch · workspace · legal entity · property (if any) · period · published_at`

Reuse `lineageFields` in `integrations/engine/cdm.ts`.

---

## 5. Dual-ledger prohibition

| Allowed | Forbidden |
|---------|-----------|
| AR subledger journals in AR book | Auto-creating Fin journals that duplicate AR without a controlled bridge |
| Importing external GL into CDM | Copying CDM GL into Fin as if Fin were the external ledger |
| Fin AP + journals for vendor ops | Second AP module for the same vendor bills |

AR→GL bridge is specified in `04-ar-to-gl-integration.md` — **explicit, idempotent, human-gated posting**.

---

## 6. Executive Intelligence read path (design)

```
CEO/CFO views  →  Read aggregators  →  Ros (occupancy)
                                    →  ArService (AR KPIs)
                                    →  FinService (ops P&L/TB if used)
                                    →  BudService (consol)
                                    →  CDM dataset (imported statements/GL)
                                    →  Completeness / freshness panel
```

Missing source → KPI shows **incomplete**, never a fabricated number.

---

## 7. Acceptance criteria (future impl)

- [ ] Documented SoR table checked into repo (this file) and referenced by EI tickets.  
- [ ] Agent tool registry (Phase 4) lists only SoR-backed readers.  
- [ ] demoData routes cannot register as agent tools.  
- [ ] Import publish cannot mutate Fin posted journals.
