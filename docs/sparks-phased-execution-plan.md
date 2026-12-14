# Sparks Evolution — Phased Execution Plan  
## 14 December 2026 (Asia/Calcutta)

Companion to `docs/sparks-phase0-repository-audit.md`.  
**Status:** Plan only until each phase is explicitly authorised.

---

## Programme rules (standing)

1. Evolve existing RealestateERP — no second app.  
2. Accounting systems remain sources — never replaced.  
3. No duplicate GL/AR/AP ledgers.  
4. No fake API “connected” status; no invented agent figures.  
5. No Car Rental OS changes.  
6. No production deploy from this programme without separate approval.  
7. W2-P2 RosService remains accepted; W2-P3 seed load stays separately gated.

---

## Phase 0 — Audit (this delivery)

| Deliverable | Status |
|-------------|--------|
| Repository audit | Done |
| Reuse map / risks / feature matrix | Done |
| Phased plan | Done |
| Code/schema changes | **None** |

**Exit:** Stakeholder accepts E0 decisions in the audit.

---

## Phase 1 — Data foundation & integration

**Goal:** Trustworthy analytical inputs.

| Workstream | Reuse | New |
|------------|-------|-----|
| Harden Excel/CSV validation, duplicate keys, freshness metadata on CDM | `integrations/engine/*` | UI badges on publish |
| Document + stub QBO connector (OAuth server contract, realm, sync history UI “Not configured”) | `connectors.ts` pattern | Server module placeholder; secrets via env |
| Clarify CDM vs Fin vs AR ownership in code comments + short ADR | Existing services | `docs/sparks-data-ownership-adr.md` |
| Workspace/entity scope on import jobs | Existing tenant fields | Stricter checks |

**Out:** CEO dashboard rebuild, LLM agents, ROS seed migration, Org table (unless ADR reopened).

**Exit tests:** Import golden files; duplicate rejected; API connection cannot show verified while `SERVER_CONNECTOR_CONFIGURED=false`.

---

## Phase 2 — Executive Intelligence

**Goal:** CEO + CFO views over **real** published CDM + Fin/AR/Ros aggregates.

| View | Primary sources |
|------|-----------------|
| CEO | CDM metrics, Ros occupancy (when available), loan/insurance CDM or tagged demos clearly labeled incomplete |
| CFO | Fin TB/P&amp;L/BS, Bud consol where authorised, AR ageing, AP from Fin |

Every KPI: period, source system, last refresh, completeness. Drill: workspace → entity → property → records.

**Exit:** No `demoData` figures on EI routes without “sample data” banner.

---

## Phase 3 — Financial intelligence modules

Unify loans, assets, insurance **intelligence** on CDM + dedicated services if needed; AR/AP intelligence pages wrap Estate AR + Fin — no second ledger.

---

## Phase 4 — Agentic backend

Orchestrator + specialist agents as **tool callers** over Phase 1–3 read APIs. Extend `analyst.ts` contracts. Server-side LLM only. Full audit of prompts/tools/results.

---

## Phase 5 — Predictive monitoring

Threshold alerts via durable job mechanism (not only `setInterval` in browser). Channels configurable.

---

## Phase 6 — Enterprise validation

Isolation, permissions, calc parity, import failure modes, agent tool ACL, performance.

---

## Immediate ask of stakeholders

1. Accept Phase 0 audit?  
2. Authorise **Phase 1 only**?  
3. Confirm QBO is in-scope for Phase 1 architecture (credentials later)?  
4. Keep Organisation layer deferred?
