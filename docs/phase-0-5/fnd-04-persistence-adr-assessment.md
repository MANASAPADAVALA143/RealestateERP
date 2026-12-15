# FND-04 — Persistence Strategy ADR Assessment  
## Read-only assessment · 15 December 2026 (Asia/Calcutta)

**Baseline inspected:** live GitHub `main` @ `e8eff5b` (FND-03d Meridian Bud seed merged)  
**Mode:** Business + technical decision assessment only  
**Authorised:** Read-only · **No migrations · no adapter rewires · no schema apply · no FND-05 · no SEC production apply**

Legend: **[Verified]** · **[Risk]** · **[Option]** · **[Recommendation]**

---

## Executive verdict

Persistence is **fragmented across four mechanisms**, with **two different classes both named `SupabaseAdapter`**, and **no typed `fin.*` / `bud.*` schemas**. Entity-identity drift (FND-03 / 03d) is largely addressed in-app; the remaining FND-04 question is **where each module’s facts live when the SPA is local vs cloud-configured**, and which path agents / FND-05 must treat as SoR.

**Recommendation:** Adopt **Option H1 — Hybrid freeze** (see §3): keep IndexedDB as the active SPA SoR for Fin/Bud/Ops/CDM demo; treat typed `ar.*` as the *target* AR cloud SoR but do not expand it in this ADR; lock ROS cloud target to `ros.*` (never document bag); **freeze growth of `estatecfo_records` for new finance entities**; defer typed Fin/Bud migrations until a separate cloud programme after SEC schema-exposure decisions.

This document does **not** authorise implementation, SQL apply, or adapter cutover.

---

## 1. Current state **[Verified]**

### 1.1 Four persistence paths

| Path | Mechanism | What uses it today | Isolation |
|------|-----------|--------------------|-----------|
| **A. IndexedDB** | `IndexedDbAdapter` in `storage.ts` (DB `estatecfo-integrations` **v9**) | Default local / demo for Fin, Bud, Ops, alerts, CDM/integration stores, AR when cloud unset | App `workspaceId` / `tenantId` indexes · **no RLS** |
| **B. Typed Postgres `ar.*`** | `db/migrations/002_ar_schema.sql` + `integrations/service/supabaseAdapter.ts` | **Intended** cloud AR via Integration/AR hooks when `VITE_SUPABASE_*` set | RLS designed; schema often **unexposed** (SEC HOLD) |
| **C. Document bag** | `estatecfo_records` via **different** `SupabaseAdapter` in `storage.ts` | `getAdapter()` / Fin·Bud·Ops when Supabase client registered | `workspace_id` column · RLS when live |
| **D. Static / demo** | `rental-os/data.ts`, Group/Estate `demoData`, CDM `baseEntities` | ROS demo UI, Group KPIs, Meridian CDM samples | None |

**No `ros_*` IndexedDB stores** exist in current `StoreName` **[Verified]** — design docs still say `ros_*`; live app ROS surface is static/demo (`src/rental-os`), not a RosService object-store path.

**No typed `fin.*` or `bud.*` Postgres schemas** in `db/migrations/` **[Verified]**.

### 1.2 Dual `SupabaseAdapter` fracture **[Risk]**

| File | Behaviour | Wired by |
|------|-----------|----------|
| `src/integrations/service/supabaseAdapter.ts` | Typed `.schema("ar").from(table)` · **AR stores only** · throws if store unmapped | `integrations/ui/hooks.ts` → `IntegrationService` / `ArService` when env set |
| `src/integrations/service/storage.ts` `SupabaseAdapter` | Upserts JSON into `estatecfo_records` for **any** `StoreName` | `lib/serviceAdapter.ts` `createStorageAdapter` → Fin/Bud/Ops/analytics |

Same class name, incompatible contracts. Cloud-configured IntegrationService cannot safely use CDM stores (`jobs`, `records`, …) on the typed adapter (unmapped → throw). SEC report already flags `.schema("ar")` as **unexposed** in production path.

### 1.3 Schema inventory vs app

| Schema / table family | Repo status | App consumer |
|-----------------------|-------------|--------------|
| `estatecfo.*` (+ CDM tables in `integration_schema.sql`) | Migrations present | Partial / connectors · not primary SPA Fin path |
| `ar.*` (13 tables) | Migrations present | Typed adapter **partial**; IDB `ar_*` remains demo default |
| `ros.*` (5 tables) | Migrations present | **No** live RosService→`ros.*` adapter |
| `estatecfo_records` | Document bag | Generic cloud `StorageAdapter` |
| `fin_*` / `bud_*` / `ops_*` / `entity_aliases` | **IDB (and bag if cloud)** only | FinService / BudService / OpsService |

### 1.4 Entity identity (post FND-03d) — out of FND-04 rewrite scope

Bud is canonical SoR for legal entities (Gnanova + Meridian seeded). Alias approve-gate + CDM/AR labelling remain. FND-04 must **not** reopen MHLP→GNV-RE or historical AR id rewrites.

### 1.5 Security coupling **[Risk]**

`supabase/phase0_5` production apply remains **HOLD**. Typed `ar` / `ros` exposure and RLS rehearsal are a **separate SEC programme**. FND-04 must not assume production RLS is live.

---

## 2. Decision questions

1. **Fin / Bud / Ops cloud:** remain IDB-primary, use document bag, or invest in typed `fin.*` / `bud.*` / `ops.*`?  
2. **AR cloud:** finish typed `ar.*` as sole cloud SoR, or allow document-bag AR?  
3. **ROS cloud:** lock target to `ros.*` (schema exists) vs invent `ros_*` IDB / bag?  
4. **Adapter governance:** one StorageAdapter implementation strategy vs dual Supabase adapters?  
5. **Cutover:** any production migration or dual-write authorised by this ADR? (**Default: No.**)

---

## 3. Options

### Option H1 — Hybrid freeze **[Recommendation]**

**What**

| Module | Near-term SoR | Cloud target (later, gated) | Forbidden now |
|--------|---------------|-----------------------------|---------------|
| Fin / Bud / Ops / alerts | **A — IndexedDB** | Typed `fin.*` / `bud.*` / `ops.*` **only after** separate schema ADR + SEC | Growing new finance entities on document bag as “permanent” SoR |
| CDM / integration jobs | **A — IndexedDB** (demo) | Prefer `estatecfo` typed CDM tables already in `integration_schema.sql`, not bag sprawl | Silent dual-write |
| AR | **A — IndexedDB** default; typed **B** when cloud + schema exposed | **B — `ar.*`** | Document-bag AR as long-term SoR |
| ROS | Static/demo until ROS service programme | **`ros.*` only** | Document bag for properties/buildings/units |
| Entity aliases | IDB `entity_aliases` (FND-03a) | Bag OK as transitional **or** typed `bud.entity_aliases` later | Cross-portfolio auto-map |

**Adapter rule:** Document the dual-adapter risk; future impl slice must **rename/consolidate** (e.g. `ArSupabaseAdapter` vs `DocumentBagAdapter`) — not in this assessment PR.

**Pros:** Matches live code; unblocks FND-05 design against known IDB/Bud SoR; avoids premature Fin/Bud migrations; aligns ROS with existing `ros.*`; freezes worst sprawl (bag-as-finance-SoR).  
**Cons:** Cloud Fin/Bud remain non-portable across devices until later; dual adapter confusion remains until an impl slice.

### Option H2 — Document bag as universal cloud SoR

**What:** All `StorageAdapter` cloud traffic → `estatecfo_records`; abandon / defer typed `ar.*` / `ros.*` for app path.

| Pros | Cons |
|------|------|
| One adapter | Weak typing; agents/SQL hard; abandons existing `ar`/`ros` migrations |
| Fast cloud demo | PK `(store_name, id)` global-id risk already documented |
| | Fights SEC/RLS investment in typed schemas |

**Not recommended** as strategic SoR — bag stays **transitional** only.

### Option H3 — Typed schemas for everything now (`fin.*` / `bud.*` / `ops.*` + finish AR/ROS)

**What:** Design + migrate typed Postgres for all operational modules; dual-write / cutover plan; expose schemas under SEC.

| Pros | Cons |
|------|------|
| Clean long-term SoR for agents | Large invasiveness; blocks FND-05 |
| RLS-ready | Depends on SEC HOLD clearance |
| | High migration / rewrite risk |

**Not recommended as FND-04 deliverable** — defer to a **Cloud Persistence Programme** after H1 accepted and SEC path clear.

### Option H4 — IDB-only forever (no cloud finance)

**What:** Explicitly abandon cloud Fin/Bud/AR for this product generation; Supabase only for Auth.

| Pros | Cons |
|------|------|
| Simplest | Contradicts existing AR/ROS migrations and Sparks multi-device intent |
| | Agents cannot cite durable multi-user books |

**Not recommended** unless business abandons cloud ERP overlay.

---

## 4. Impact if Option H1 is later implemented (gated)

| Area | Impact | Production SQL? |
|------|--------|-----------------|
| Docs / ADR acceptance | Locks SoR map for FND-05 / EI | No |
| Adapter rename / tests | Clarify dual Supabase classes | No |
| AR typed path | Finish mapping + RPCs only when SEC exposes `ar` | **Separate** |
| ROS | Service design targets `ros.*` | **Separate** |
| Fin/Bud typed | Out of FND-04; new ADR | **Separate** |
| Document bag | No new finance store_names as permanent SoR | No |
| Historical data | No rewrite of AR/CDM entity ids | N/A |

**Still forbidden without separate approval:** production migration apply · SEC-01 · FND-05 posting · dual-write cutover · deleting IDB demo path.

---

## 5. Compatibility with FND-05 / consolidation / agents

| Concern | Under H1 |
|---------|----------|
| AR→GL bridge | Designs against **ArService + FinService** on shared `StorageAdapter` (IDB in demo); entity resolve via Bud (03d) |
| Consolidation | Bud entities already seeded; persistence path does not merge portfolios |
| Agents (future) | Must read module SoR, not demoData; cloud agents blocked on Fin/Bud until typed or bag policy revisited |
| Workspace | Still app-enforced on IDB; cloud RLS remains SEC |

---

## 6. Decision table (assessment exit)

| Matter | Finding | Needs business approval | Needs technical approval | Impl authorised? |
|--------|---------|-------------------------|--------------------------|------------------|
| Dual SupabaseAdapter fracture | Confirmed risk | Aware | Yes (rename later) | **No** |
| Fin/Bud typed schemas now | Not recommended | Confirm | — | **No** |
| Document bag as permanent Fin SoR | Not recommended | Confirm | — | **No** |
| **Option H1 Hybrid freeze** | **Recommended** | **Yes** | Yes | **No** until you say |
| Option H2 bag-universal | Viable short hack | Yes | Yes | **No** |
| Option H3 full typed now | Defer | Would be major programme | Yes | **No** |
| Option H4 IDB forever | Not recommended | Would reverse cloud intent | Yes | **No** |
| ROS → `ros.*` target | Lock in H1 | Confirm | Yes | Design only |
| AR → `ar.*` target | Lock in H1 | Confirm | Yes | Design only |
| Production migrations / SEC | HOLD | Security owner | DBA | **No** |
| FND-05 | After H1 decision | — | — | **No** until authorised |

---

## 7. Recommended sequence

1. **Accept or reject Option H1** (this assessment).  
2. If accepted → optional **FND-04 implementation** slice (docs + adapter rename/consolidation tests only — still no SQL apply) under a new authorisation phrase.  
3. **FND-05** AR→GL against IDB/Bud SoR (separate authorisation).  
4. **SEC** expose/rehearse `ar`/`ros` independently.  
5. **Cloud Persistence Programme** (typed Fin/Bud or bag retirement) only after SEC + product need.

Do not start schema migrations or FND-05 in parallel with an undecided persistence SoR.

---

## 8. Immediate ask

Please choose one:

1. **Approve Option H1** for a future FND-04 **implementation** authorisation (docs + adapter hygiene; no SQL).  
2. **Approve Option H2 / H3 / H4** instead (state which).  
3. **Request deeper analysis** on a single module (e.g. AR typed cutover only).

This document itself does **not** authorise code, migrations, or seed changes.

---

## Files inspected (non-exhaustive)

`storage.ts` (IDB v9 + document-bag SupabaseAdapter) · `supabaseAdapter.ts` (typed `ar.*`) · `serviceAdapter.ts` / `integrations/ui/hooks.ts` · `db/migrations/{001–004,006}` + README · `db/integration_schema.sql` · `supabase/phase0_5/ACCEPTANCE_REPORT.md` · Phase 0.5 docs `02`/`03`/`05` · FND-03d report · Sparks Phase 0 audit §3.10 · Fin/Bud/AR service entrypoints · `src/rental-os` (no `ros_*` stores)
