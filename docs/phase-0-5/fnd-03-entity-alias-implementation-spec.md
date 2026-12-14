# FND-03 — Legal Entity Alias Registry  
## Implementation specification (design acceptance required)

**Date:** 14 December 2026 (Asia/Calcutta)  
**Baseline:** `main` @ `5fe3225` (FND-01 merged) · Phase 0.5 design `6dbdaaa`  
**Mode:** Specification only · **No code, schema apply, or data migration authorised by this document**  
**Discovery:** Confirmed against live repo (Bud seed, CDM `baseEntities`, AR/CDM MHLP samples, ROS soft `entityId`)

---

## 0. Decision lock (required before coding)

| Decision | Recommendation | Status |
|----------|----------------|--------|
| Canonical app registry | **Bud `LegalEntity`** (`entities` store / BudService) | Proposed |
| Auto-map `MHLP` → `GNV-RE` | **Forbidden** unless verified legal evidence + explicit business approval | **Locked: do not assume** |
| Demo portfolios | Retain **Gnanova (`GNV-*`)** and **Meridian (`MHLP`, `BRL`, `CCL`, …)** as **separate** legal entities | Proposed |
| Historical AR/CDM ids | Leave unchanged until a **separately approved** remapping migration | Proposed |
| Workspace scope | Every alias row keyed by `workspaceId`; no cross-workspace resolve | Proposed |

**Evidence that MHLP ≠ GNV-RE by name/form [Verified]:**

- Bud seed: `GNV-RE` = “Gnanova Real Estate Pvt Ltd” (`budService.seedDefaultEntities`).  
- CDM / integrations master: `MHLP` = “Meridian Holdings LP” (`integrations/service/master.ts`, `categories.ts` entity_master sample).  
- No repository document equates the two legal persons.

The illustrative `MHLP → GNV-RE` line in earlier `03-persistence-entity-reconciliation.md` is **withdrawn as a default mapping**.

---

## 1. Problem statement

Multiple identity systems coexist without a governed bridge:

| Area | Ids in use | Role |
|------|------------|------|
| Bud | `GNV-RE`, `GNV-PROP`, `GNV-INFRA` | Registry + CRUD |
| ROS / Rental OS seeds | Soft `entityId` GNV-* | Property / tenant soft refs |
| AR | `MHLP`, `BRL`, `CCL`, … | Subledger throughout |
| CDM / integrations | `MHLP`, `RCP`, `MCL`, `BRL`, `CCL`, `SLH` | Import master + matching aliases (ephemeral / template-level, not Bud-linked) |

CDM matching already supports **string aliases**, but they are **not** a persistent, workspace-scoped, human-approved registry tied to Bud.

---

## 2. Target architecture

```
┌─────────────────────────────────────────────┐
│  Bud Legal Entity Registry (canonical)      │
│  id / code / legal name / form / currency…  │
└─────────────────────┬───────────────────────┘
                      │ canonical_entity_id
┌─────────────────────▼───────────────────────┐
│  Entity Alias Registry (workspace-scoped)   │
│  alias · source_system · status · audit     │
└──────┬──────────┬──────────┬────────────────┘
       │          │          │
      AR        ROS        CDM imports
   (resolve)  (validate)  (match on import)
```

**Rules**

1. Bud owns canonical rows.  
2. Alias registry owns external/source codes.  
3. Unknown alias → **Unmapped** (reportable); never silent create-or-merge.  
4. Approval required to mark alias `approved`.  
5. Rejected aliases must not resolve.

---

## 3. Data model (logical)

### 3.1 Canonical — existing Bud `LegalEntity` (no redesign required for v1)

Reuse fields already on Bud entities (id, code, name, type, currency, country, registration, taxId, fiscalYearStartMonth, holding flag, status, timestamps, workspaceId).

**v1 addition (optional soft):** `portfolioTag?: "gnanova" | "meridian" | "other"` for UI filtering — only if product wants it; not required for alias correctness.

### 3.2 New — `EntityAlias` (application store; IndexedDB first)

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | UUID |
| `workspaceId` | string | **Required** tenant boundary |
| `canonicalEntityId` | string | Bud entity `id` |
| `alias` | string | External code (trimmed, case policy: store original + `aliasNormalized` upper) |
| `sourceSystem` | enum/string | `bud` \| `ar` \| `ros` \| `cdm` \| `excel` \| `yardi` \| `qbo` \| `other` |
| `status` | `proposed` \| `approved` \| `rejected` | Default `proposed` |
| `notes` | string? | Human rationale |
| `createdAt` / `updatedAt` | ISO | |
| `proposedBy` / `approvedBy` / `approvedAt` | string / ISO? | |
| `rejectedBy` / `rejectedAt` | optional | |

**Uniqueness (within workspace):**  
`(workspaceId, sourceSystem, aliasNormalized)` unique among rows with `status != rejected` (or unique among proposed+approved — pick one in impl; recommend unique for non-rejected).

**Uniqueness:** same alias may exist for different `sourceSystem` values only if product allows; default **unique per workspace+aliasNormalized** regardless of source (safer for consolidation).

### 3.3 Persistence

| Horizon | Store |
|---------|-------|
| v1 (authorised impl) | IndexedDB via `StorageAdapter` new store e.g. `entity_aliases` + `workspaceId` index |
| Cloud later | Typed table under separate schema ADR — **not** in FND-03 first slice |

No production Postgres migration in FND-03 v1 unless separately approved.

---

## 4. Service interfaces (proposed)

```ts
// Pseudocode — not implemented
interface EntityAliasService {
  listAliases(filter?: { status?; sourceSystem?; canonicalEntityId? }): Promise<EntityAlias[]>;
  proposeAlias(input: ProposeAliasInput): Promise<EntityAlias>;
  approveAlias(id: string, by: string): Promise<EntityAlias>;
  rejectAlias(id: string, by: string, reason?: string): Promise<EntityAlias>;
  resolve(alias: string, sourceSystem?: string): Promise<ResolveResult>;
  // ResolveResult: { kind: "approved", entity } | { kind: "unmapped", alias } | { kind: "ambiguous", candidates }
  listUnmapped(from: UnmappedScanSource[]): Promise<UnmappedRow[]>;
}
```

Factory: **workspace-keyed** via existing FND-01 `createWorkspaceServiceCache` (same pattern as Fin/Bud/Ops).

**Resolve policy**

- Only `approved` aliases resolve.  
- Ambiguous (two approved canonicals for same alias) → error / ambiguous; block import publish.  
- Empty alias → invalid.

---

## 5. Admin UI (Rental OS / Bud area)

Route proposal: `/rental-os/entities/aliases` (or tab on existing Entity Registry).

| View | Behaviour |
|------|-----------|
| Canonical list | Existing Entity Registry (Bud) |
| Alias table | Filter by status / source; approve / reject actions |
| Propose | Pick canonical + enter alias + source |
| Unmapped report | Scan AR book entityIds + latest CDM entity codes + ROS property entityIds not in approved map or Bud codes |

No silent “create entity from alias” button in v1.

---

## 6. Integration points (read / validate only in v1)

| Consumer | v1 behaviour |
|----------|--------------|
| CDM import validate | Prefer alias registry over ad-hoc master aliases when resolving entity codes; emit unmapped errors |
| AR analytics scope | Label invoices whose `entityId` is not Bud id and not approved alias as **Unmapped** |
| ROS property create/update | Soft validate: warn if `entityId` not in Bud registry and not approved alias (hard fail optional flag) |
| Bridge / historical AR | **No** bulk rewrite of `entityId` |

Hard FK from `ros.properties.entity_id` → Bud remains **out of v1** (schema change).

---

## 7. Seed / demo stance

| Portfolio | Canonical Bud rows | Aliases |
|-----------|--------------------|---------|
| Gnanova | Existing GNV-* seeds | Optional self-alias `GNV-RE`→`GNV-RE` not required |
| Meridian | **Create Bud entities** for MHLP, BRL, CCL, … **only when** product accepts Meridian as in-app legal entities for that workspace — OR leave Meridian codes unmapped until approved | Never auto-link to GNV-* |

**Recommended demo policy:** In workspace `meridian-ventures`, seed **Meridian** legal entities into Bud (MHLP, etc.) as first-class canonicals *or* keep them CDM-only and show unmapped until finance decides. Do **not** collapse into Gnanova.

---

## 8. Tests (when implementation authorised)

| ID | Case |
|----|------|
| T1 | Propose + approve alias resolves |
| T2 | Rejected alias does not resolve |
| T3 | Duplicate alias in same workspace rejected |
| T4 | Alias in WS_A does not resolve in WS_B |
| T5 | Unmapped report lists AR `MHLP` when no approved alias and no Bud `MHLP` |
| T6 | Approving MHLP→GNV-RE is **not** seeded by default; only possible via explicit approve API/UI |
| T7 | Factory workspace isolation (FND-01 pattern) |

---

## 9. Migration safeguards

1. No automatic rewrite of AR/ROS/CDM historical `entityId`.  
2. Any future remapping job requires: dry-run report, human approval token, idempotent updates, rollback id list.  
3. FND-05 AR→GL must consume **canonical** entity ids only after resolve.  
4. SEC-01 / production RLS apply remain separate.

---

## 10. Acceptance gates (implementation complete)

- [ ] One canonical registry per workspace = Bud LegalEntity  
- [ ] Persistent alias store with propose/approve/reject + audit  
- [ ] Duplicate detection  
- [ ] Unmapped report for AR + CDM (+ ROS soft refs)  
- [ ] ROS validation warning/error path documented and tested  
- [ ] Historical records unchanged  
- [ ] No FND-05 / SEC / AI / CRO changes in the same PR  
- [ ] Explicit business decision recorded if any cross-portfolio alias is approved  

---

## 11. Implementation backlog slices (after this spec is accepted)

| Slice | Content |
|-------|---------|
| **FND-03a** | Types + store + EntityAliasService + tests (no UI) |
| **FND-03b** | Admin UI approve/reject + unmapped report |
| **FND-03c** | Wire CDM validate + AR analytics unmapped labels |
| **FND-03d** | Optional Meridian Bud seed entities (product decision) |

---

## 12. Out of scope

FND-02 Auth membership · FND-05 AR→GL coding · Production migrations · AI agents · Car Rental OS · Silent MHLP↔GNV linkage
