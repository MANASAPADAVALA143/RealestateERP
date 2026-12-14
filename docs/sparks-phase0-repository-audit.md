# Phase 0 — Repository Audit  
## Evolve RealestateERP → Agentic Real Estate Finance & Executive Intelligence Platform

**Date:** 14 December 2026 (Asia/Calcutta)  
**Mode:** Read-only inspection · **No feature implementation in this phase**  
**Product reference:** Sparks Finance–style intelligence layer (consolidate / analyse / advise — **not** replace QuickBooks/Xero/Sage)

Legend: **[Verified]** · **[Partial]** · **[Missing]** · **[Risk]**

---

## 1. Executive summary

RealestateERP (`gnanova-group-cfo`) is already a **large multi-surface React SPA** with substantial finance, AR, budgeting, integrations, rental operations, and demo executive screens. The fastest path to a Sparks-like platform is **reuse and consolidation**, not a greenfield app.

| Area | Verdict |
|------|---------|
| Stack | Vite + React 18 + TS + Tailwind + React Router + Recharts + SheetJS + Supabase client **[Verified]** |
| Persistence | IndexedDB-first via `StorageAdapter`; optional Supabase when configured; Postgres schemas exist in `db/` **[Verified]** |
| Accounting replacement | **Must not** — integrations already treat ERP/Excel as sources into a CDM **[Verified]** |
| Real backend AI agents | **Missing** — rule-based analyst + simulated CRO collections agent only **[Verified]** |
| QuickBooks Online OAuth | **Missing** as connector; ERP/Yardi/Excel file path exists; `SERVER_CONNECTOR_CONFIGURED = false` **[Verified]** |
| Org → Workspace → Entity hierarchy | Workspace + soft entity ids exist; **Organisation layer not implemented** (W2-P0 ADR deferred) **[Verified]** |
| Duplicate surfaces | High — Group demo (`demoData`), Gnanova Realestate, Estate AR, Rental OS, Bud, Fin, Integrations CDM **[Risk]** |
| Car Rental OS | Separate product surface — **out of scope for this evolution** (prompt rule 11) **[Verified]** |

**Phase 0 recommendation:** Accept this audit; authorise Phase 1 only after agreeing reuse map and non-duplication rules. Do **not** start new CEO/CFO dashboards until data ownership and CDM freshness are locked.

---

## 2. Files / areas inspected

| Area | Paths |
|------|-------|
| App entry / routes | `src/App.tsx`, `src/components/AppShell.tsx`, `src/rental-os/RentalOsShell.tsx` |
| Group finance UI | `src/pages/*` (Dashboard, Loans, Insurance, Assets, Statements, Cash, …) |
| Estate / IFRS demo | `src/estate/*` |
| Gnanova Realestate | `src/realestate/*` |
| Rental OS | `src/rental-os/*` (incl. accepted W2-P1/P2 RosService) |
| AR | `src/ar/engine/*`, `src/ar/pages/*` |
| Fin (AP/GL) | `src/fin/*` |
| Bud / consolidation | `src/bud/*` |
| Ops | `src/ops/*` |
| Integrations / CDM | `src/integrations/engine/*`, `service/*`, `pages/*` |
| Analytics / alerts | `src/analytics/*`, `src/alerts/*` |
| Auth / storage | `src/lib/AuthContext.tsx`, `demoMode.ts`, `serviceAdapter.ts`, `integrations/service/storage.ts` |
| DB | `db/migrations/*`, `db/seeds/*`, `db/integration_schema.sql`, `supabase/phase0_5/*` |
| Tests | `tests/*.test.ts` |
| Prior Wave docs | `w2-p0`…`w2-p3-*.md`, `wave2-readiness-assessment.md` |
| Supplemental inventory | [Phase 0 finance/AI inventory](bc-21b99146-ceff-5963-853c-6a3d31b7abb8) (read-only) |

---

## 3. What already works (reuse first)

### 3.1 Frontend / UX **[Verified]**

- Premium navy / gold visual language across shells.
- Deep route tree: Group CFO, Estate, Gnanova Realestate, Data Integrations, AI Analyst, Rental OS, Car Rental OS.
- KPI cards, charts (Recharts), drill pages exist in multiple modules.

### 3.2 Rental OS property master (W2-P1/P2 Accepted) **[Verified]**

- `RosService` + IndexedDB `ros_*` for Property → Building → Unit.
- Workspace-scoped CRUD; UI cutover on Properties/Buildings/Units.
- Cloud flag off; Postgres `ros.*` schema present but not SPA SoR yet.
- **Open:** W2-P3 unit uniqueness / seed migration still **NO-GO** until D-01…D-04 signed.

### 3.3 Estate AR **[Verified / Partial]**

- Full AR UI under `/estate/ar/*`: tenants, leases, billing, invoices, payments, ageing, collections, disputes, reports, settings.
- Engines: billing, ledger, analytics, intelligence, importer, FX.
- Soft property references; bridge from ROS seed leases exists (`rental-os/bridge.ts`) — do not silently dual-write.

### 3.4 Fin module (AP / GL / statements) **[Verified / Partial]**

- `finService.ts` (~685 LOC): CoA, journals, vendor invoices, AP payments, bank recon, period close, TB / P&amp;L / BS pages under `/rental-os/finance/*`.
- Local storage-backed operational ledger — **not** a second copy of imported accounting CDM by design intent, but governance must keep them distinct.

### 3.5 Bud / consolidation **[Verified / Partial]**

- Budgets, variance, forecasts, consolidated P&amp;L / BS / TB, intercompany (`/rental-os/budgeting/*`).
- `LegalEntity` model in Bud; still soft-linked to ROS `entityId`.
- Still imports S1 `properties` from `rental-os/data.ts` in places (consumer cutover debt).

### 3.6 Integrations / Excel / CDM **[Verified]**

- Excel/CSV upload pipeline: parse → map → validate → reconcile → publish → history.
- Categories cover GL, TB, P&amp;L, BS, CoA, AR/AP-ish, loans, etc. (`categories.ts`).
- Connector registry: Excel, Yardi Voyager 8, SAP S/4, B1, Oracle Fusion, NetSuite, Dynamics — **file mode live**; API mode gated.
- `SERVER_CONNECTOR_CONFIGURED = false` — API never shown as connected falsely **[Verified]**.
- Rule-based **AI Financial Analyst** (`integrations/engine/analyst.ts`) answers fixed intents from **published CDM** with sources/basis — strong reuse for Sparks assistant **without** inventing numbers.

### 3.7 Loans / Assets / Insurance **[Partial]**

| Surface | Status |
|---------|--------|
| Group `/loans`, `/assets`, `/insurance` | Demo UI over `src/lib/demoData.ts` |
| `/gnanova/realestate/loans|assets|insurance` | Parallel portfolio UI |
| `/companies/:id/loans|assets|insurance` | Company-scoped demo pages |
| Ops Asset Register | Operational facilities assets (`ops_assets`) under Rental OS — **not** a fixed-asset depreciation register |
| Integrations loan / asset categories | Importable into CDM when mapped; **no dedicated loan/insurance transaction service** |

**Reuse:** Promote CDM + Fin/Ops as SoR candidates; demote `demoData` pages to “sample” or rewire to CDM.

### 3.8 Analytics & alerts **[Partial]**

- Rental OS analytics: executive dashboard, AR aging, rev/exp trend, occupancy, maint cost.
- Alerts centre + engine with workspace field — needs verification of scheduler (likely client-side today).

### 3.9 Auth / tenancy **[Partial]**

- Supabase auth client; local demo mode disables sign-in.
- `workspaceId` **hardcoded** `meridian-ventures` in AuthContext.
- Postgres: `estatecfo.workspaces`, `user_workspaces`, RLS helpers in migrations / phase0_5.
- **Organisation** parent: explicitly **not** in Wave 2 (W2-P0 D3).
- Phase 0.5 RLS rehearsal scripts exist; production Phase 0.5 remains on **HOLD** per `supabase/phase0_5/ACCEPTANCE_REPORT.md` **[Verified]**.

### 3.10 Persistence split (important for agents) **[Verified]**

| Path | Used by | Notes |
|------|---------|-------|
| IndexedDB via `StorageAdapter` | Fin, Bud, Ops, ROS, alerts, most local work | No RLS |
| Typed Postgres `ar.*` (when cloud adapter) | AR via `supabaseAdapter.ts` | Dual path vs IDB |
| Document bag `estatecfo_records` | Generic Supabase adapter path | Fin/Bud cloud not typed schema |
| Target `ros.*` schema | ADR cloud SoR | App RosService still IndexedDB factory |

**Fin sticky singleton:** `getFinService` can bind the first workspace for the session — multi-workspace switching risk before agent write tools.

---

## 4. What is partially implemented

| Capability | Gap |
|------------|-----|
| Executive Group Dashboard | Rich UI, **demo figures** — not CDM/Fin-backed |
| Financial statements | Exist in Fin + Bud + Estate + Group pages — **multiple calculators**, not one governed pipeline |
| Excel import | Strong; needs stricter link to executive KPIs and freshness badges |
| ERP connectors | Adapters/aliases; no live API |
| Workspace isolation | Service-level in ROS/Fin/AR stores; Auth does not select membership |
| Legal entity | Soft strings + Bud registry; not enforced FK everywhere |
| Rental OS AI routes | `ComingSoonPage` — deferred to Group AI Analyst |
| Seed vs RosService consumers | Command Centre / Tenants / Leases / Billing / Bud still on S1 |
| Alerts scheduling | Framework present; **reliable backend jobs** not evidenced as production-grade |
| W2-P3 seed migration | Design accepted; uniqueness policy unresolved |

---

## 5. What is missing (Sparks-critical)

| Requirement | Status |
|-------------|--------|
| Organisation layer above workspace | **Missing** (ADR deferred) |
| Unified CEO / CFO Executive Intelligence module (single SoR-backed) | **Missing** as governed product (demo fragments exist) |
| QuickBooks Online OAuth 2.0 server connector | **Missing** (not in connector family list) |
| Real specialist agents + orchestrator (server-side LLM + tools) | **Missing** |
| Conversational assistant with RBAC tool calls | **Partial** rule engine only |
| Evidence-linked predictive monitoring jobs | **Missing** / incomplete |
| Single asset / loan / insurance SoR | **Missing** (demo + ops + CDM split) |
| Floor as entity | Intentionally scalar in W2 — OK unless product changes |

---

## 6. Reuse map (do not duplicate)

| Sparks capability | Reuse | Avoid |
|-------------------|-------|-------|
| Excel / CSV finance import | `integrations/*` pipeline | New parallel importer |
| Accounting source pattern | Extend `connectors.ts` + server connector flag | Fake “Connected” UI |
| QBO | New connector id + **server** OAuth module | Frontend secrets |
| P&amp;L / BS / CF / TB | Fin reports + Bud consol + CDM metrics | Third ledger |
| AR intelligence | Estate AR engines + analytics pages | Second AR ledger |
| AP intelligence | Fin vendor invoices / payments | Duplicate AP |
| Property intelligence | RosService + analytics occupancy/yield | New property DB |
| Loans / insurance / assets | CDM categories + later SoR service; retire demoData drive | Copy demo arrays into agents |
| AI Q&amp;A | Extend `analyst.ts` intents → later LLM orchestrator wrapping same tools | Frontend-only chat that invents KPIs |
| Alerts | `src/alerts` | Browser-only cron as sole scheduler |
| CRO agents | **Do not modify** Car Rental OS | — |

---

## 7. Architecture decisions for the evolution (proposed — not implemented)

| ID | Decision | Rationale |
|----|----------|-----------|
| E0-1 | Platform remains one SPA; add **Executive Intelligence** nav section that **composes** existing services | Prompt: evolve, don’t replace |
| E0-2 | CDM published records = analytical SoR for imported accounting; Fin/AR/Ops remain operational SoR for their posts | Governance §11 |
| E0-3 | Organisation layer = **Phase 1+ ADR**; until then consolidate at **workspace + legal entity** | Matches W2-P0 |
| E0-4 | QuickBooks = source system via server OAuth; never write back without human approval workflow | Sparks vision |
| E0-5 | Agents call **read tools** over CDM/Fin/AR/Ros only; no autonomous posting | Prompt §11 |
| E0-6 | Car Rental OS frozen | Prompt rule 11 |
| E0-7 | W2-P3 seed policy must not block Phases 1–2 if executive KPIs prefer CDM/Fin; ROS seed load remains separately gated | Avoid mixing programmes |

---

## 8. Data integrity & security risks

| Risk | Severity | Notes |
|------|----------|-------|
| Demo KPIs mistaken for live finance | **Critical** | `demoData` dashboards |
| Dual/triple statement engines disagree | High | Fin vs Bud vs Estate vs Group |
| Hardcoded workspace | Critical for multi-tenant | AuthContext |
| API connector shown connected | Mitigated today | Flag false |
| Seed PROP collisions vs RosService uniqueness | High for ROS import | W2-P3 D-01 |
| Client-only “agents” | High trust risk | CRO note: simulated |
| Secrets in frontend | Must remain forbidden | QBO tokens server-only |
| Cross-surface ID assumptions | High | realestate `meridian` ≠ ROS PROP / workspace |
| Fin sticky workspace singleton | High | Agent/tools may read wrong workspace after switch |
| Dual AR cloud vs IDB adapters | High | Incomplete typed cloud for Fin/Bud/ROS |
| AR → GL posting | High | Deferred (Wave 4 / ADR); agents must not auto-post |
| Entity code drift (GNV-* vs MHLP-*) | High | Consolidation / agent answers can mix portfolios |
| Phase 0.5 production HOLD | Critical before write agents | Invite/provision incomplete |

---

## 9. Tests & deployment posture

- Tests: `tests/rental-os-wave2-p1|p2`, AR, Bud IC, integrations, CRO — **[Verified]** present.
- No production deploy authorised by this programme.
- Cloud ROS / Supabase apply status often **NOT VERIFIED** in prior audits.

---

## 10. Feature status matrix (baseline)

| Feature | Existing | Modified | New | Tested | Notes |
|---------|----------|----------|-----|--------|-------|
| Group executive dashboard | Demo | — | — | UI only | Rewire later |
| CEO/CFO EI module | Fragments | — | Needed | — | Phase 2 |
| Excel/CSV import | Yes | — | — | Partial | Strengthen Phase 1 |
| CDM publish/reconcile | Yes | — | — | Partial | |
| ERP file connectors | Yes | — | — | Partial | |
| QuickBooks OAuth | No | — | Needed | — | Phase 1 arch |
| Fin GL/AP/statements | Yes | — | — | Partial | |
| Estate AR | Yes | — | — | Partial | |
| Bud consolidation | Yes | — | — | Partial | |
| Loans/Assets/Insurance SoR | Demo / split | — | Needed | — | Phase 3 |
| RosService PBU | Yes (P2) | — | — | Yes | |
| Rule-based AI analyst | Yes | — | — | Partial | Phase 4 extend |
| LLM agent orchestrator | No | — | Needed | — | Phase 4 |
| Predictive job alerts | Partial | — | Needed | — | Phase 5 |
| Org hierarchy | No | — | Optional ADR | — | |
| CRO | Yes | **Frozen** | — | — | Out of scope |

---

## 11. Phased execution plan (authorisation gates)

| Phase | Scope | Gate before start |
|-------|-------|-------------------|
| **0** | This audit | Complete |
| **1** | CDM hardening, Excel UX, QBO architecture (not fake-connected), entity/workspace governance docs + minimal schema only if approved | Explicit approval; no ledger ownership change |
| **2** | CEO/CFO Executive Intelligence **reading** CDM + Fin + AR + Ros KPIs; freshness/source labels; drill-down | Phase 1 acceptance; no new ledger |
| **3** | Unify loans/assets/insurance intelligence on CDM/services; AR/AP intelligence views without second ledger | Design review |
| **4** | Backend agent orchestrator + specialist tools wrapping existing engines; assistant UI | Security review; LLM secrets |
| **5** | Scheduled monitoring / alerts (server or documented job runner) | Ops approval |
| **6** | Isolation, calc, import, agent permission tests | Release checklist |

**Recommended near-term focus:** Phases **0 → 1 → 2 → 3** before heavy agent spend.

---

## 12. Local Windows note (environment, not product)

`npm install` / `npm run dev` from `C:\Windows\System32` fails (`EPERM` / missing `package.json`).  
Run from the cloned repo folder, e.g. `cd C:\Users\…\RealestateERP` then `npm install` && `npm run dev`.  
Cloud Agent `127.0.0.1:5173` is not reachable from a laptop Chrome tab without Cursor port preview.

---

## 13. Phase 0 exit criteria

- [x] Repository mapped  
- [x] Reuse vs new called out  
- [x] Risks listed  
- [x] Phased plan with gates  
- [ ] Stakeholder acceptance of E0-1…E0-7  
- [ ] Authorisation for Phase 1 only  

**Implementation of dashboards, QBO, agents, schema changes:** **not started** (per prompt).
