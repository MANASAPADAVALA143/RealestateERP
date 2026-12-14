# FND-03c1 — CDM / AR Entity Integration Audit  
## Read-only · 14 December 2026 (Asia/Calcutta)

**Baseline inspected:** live GitHub `main` @ `20be526` (FND-03b merged)  
**Mode:** Audit only · **No code, migrations, rewrites, commits, or deployments**  
**Out of scope:** FND-05 · SEC · AI · CRO · FND-03c2/c3 implementation

Legend: **[Verified]** · **[Gap]** · **[Risk]** · **[Recommendation]**

---

## Executive verdict

FND-03a/b delivered a **Bud-canonical, workspace-scoped, approval-gated** alias registry and admin UI. **Neither CDM import validation nor AR analytics/import paths call `EntityAliasService` yet.** CDM still resolves entities against its own master (`baseEntities` + published `entity_master` + import **links** aliases). AR stores and filters raw `entityId` strings with **no** Bud/alias resolve step.

Therefore FND-03c must be split carefully: **read-path labelling and validate-time resolve first**; **never** rewrite historical AR/ledger ids in the same slice as FND-05.

---

## 1. CDM entity import and matching flow **[Verified]**

### Pipeline

```
File → parse/adapt → FieldMapping → ValidationContext → validateRows → matchRecord
     → ImportJob records (entityId stamped) → publish
```

Key files:

| Step | Path |
|------|------|
| Categories / samples | `src/integrations/engine/categories.ts` (`entity_master`, MHLP samples) |
| Match engine | `src/integrations/engine/matching.ts` (`matchRecord`) |
| Validate | `src/integrations/engine/validate.ts` |
| Master assembly | `src/integrations/service/service.ts` `master()` / `context()` / `toRecord()` |
| Static Meridian catalog | `src/integrations/service/master.ts` (`baseEntities`: MHLP, RCP, MCL, BRL, CCL, SLH) |

### How entity codes resolve today

1. `IntegrationService.master(tenantId)` builds entity master from:
   - If `tenantId === meridian-ventures`: **static** `baseEntities`
   - Plus published CDM `entity_master` rows
2. Import **links** (`kind: entity`) append string aliases onto master ids → `entityAliases` map
3. `validateRows` builds `entityContext.master` with those aliases
4. `matchRecord("entity", …)` order: **exact id** → **alias list on master** → **name “possible”** → unmatched/new
5. On import, `toRecord` sets `entityId` to **matched masterId or raw source** (`ids.entities.get(normalizeId(entity)) ?? entity`)

### Gaps vs FND-03 alias registry

| Behaviour | Today | FND-03 intent |
|-----------|-------|----------------|
| Alias SoR | Import links + master.aliases | Bud `entity_aliases` approved only |
| Canonical SoR | CDM master (Meridian-centric for default tenant) | Bud `LegalEntity` |
| Approval | Link UI / confirm new | propose → **approve** |
| Workspace | `tenantId` on jobs (often = workspace string) | `workspaceId` on alias rows |
| Bud awareness | **None** | Required |

**[Gap]** CDM never calls `getEntityAliasService`.  
**[Risk]** Name-based `possible` match can pressure operators to link distinct legal persons (e.g. similar names) without Bud governance.

---

## 2. AR entity-resolution flow **[Verified]**

### Subledger identity

AR tenants, leases, invoices, payments, journals, etc. carry **`entityId: string`** (`src/ar/engine/types.ts`). Analytics `inScope` compares **exact string equality** (`analytics.ts`).

### Population paths

| Path | Behaviour |
|------|-----------|
| Operational UI / billing | Copies `lease.entityId` / tenant entity onto invoices (`billing.ts`) |
| AR importer from CDM-ish rows | `entityId: values.entityId \|\| … \|\| propertyEntities[propertyId]` (`importer.ts`) — **passthrough**, no Bud resolve |
| FX | `settings.entityCurrencies[entityId]` keyed by raw id |
| Ledger journals | Header `entityId` from operational events |

### Gaps

| Check | Status |
|-------|--------|
| Call EntityAliasService.resolve | **Absent** |
| Unmapped label in invoice UI | **Absent** (UI shows raw `invoice.entityId`) |
| Block post if unmapped | **Absent** |
| Rewrite historical entityId | **Not present** (good — must stay that way in c2) |

**[Risk]** Demo AR books using `MHLP` / `BRL` / `CCL` will continue to look “normal” in AR while Bud only has `GNV-*` unless Meridian entities are seeded (FND-03d) or aliases approved.

---

## 3. Existing alias-service integration points **[Verified]**

| Consumer | Wired? | Notes |
|----------|--------|-------|
| `EntityAliasService` | Yes | `src/bud/entityAliasService.ts` |
| Admin UI | Yes | `/rental-os/entities/aliases` (FND-03b) |
| Unmapped scan collectors | Partial | `unmappedEntityScan.ts` reads AR invoices + CDM `baseEntities` for **admin queue only** |
| CDM `validateRows` / `matchRecord` | **No** | |
| `IntegrationService.context` | **No** | |
| AR analytics / pages | **No** | |
| ROS property CRUD | **No** | RosService not on this main cut for soft-ref validation |
| Fin / Bud consol | **No** | |

**Safe extension points for FND-03c2 (no rewrite):**

1. `IntegrationService.context` / `master` — merge **approved** aliases from `EntityAliasService` into validate context (prefer over link-only aliases for resolve).  
2. `validateRows` entity match — treat resolve `unmapped` as error; `ambiguous` as error.  
3. AR display helpers — `resolve` + badge “Unmapped” / show canonical code.  
4. Optional: AR create/post guard (policy flag) — refuse new posts with unmapped entityId.

---

## 4. Workspace isolation and approval enforcement **[Verified]**

| Control | Alias registry (03a/b) | CDM | AR |
|---------|------------------------|-----|-----|
| Workspace key | `workspaceId` on rows + FND-01 factory | `tenantId` on jobs/records | `workspaceId` on book rows |
| Cross-WS alias leak | Blocked by design/tests | N/A (tenant-scoped master) | N/A |
| Only approved resolve | **Yes** (proposed/rejected ignored) | Links act as aliases without Bud approve | N/A |
| Empty workspace | Factory throws | — | — |
| Auth membership | Still hardcoded `meridian-ventures` (FND-02 deferred) | Uses DEFAULT_TENANT often | Same demo WS |

**[Risk]** CDM `tenantId` and Bud `workspaceId` are **conventionally** the same string for demo, but not enforced as one tenancy model. c2 must pass the **same** workspace id into `getEntityAliasService` as the import tenant/workspace.

**[Gap]** Approval in alias UI does not currently affect CDM publish eligibility.

---

## 5. Unmapped and duplicate handling **[Verified]**

### Alias registry

- Duplicate **non-rejected** alias → propose throws.  
- Ambiguous approved set → `resolve` returns `ambiguous`.  
- Admin UI warns on duplicate normalized aliases.  
- Unmapped queue: AR + CDM base catalog via `listUnmapped`.

### CDM

- Unmatched entity on non-master imports → **error** (`entity_unmatched`).  
- Possible name duplicate → **error**.  
- Entity master new codes → allowed as `new` on master import.  
- Does **not** consult Bud unmapped report.

### AR

- No unmapped concept; unknown codes are just strings.

---

## 6. Historical-record and ledger-impact assessment **[Risk]**

| Action | Impact if done naively | Audit stance |
|--------|------------------------|--------------|
| Rewrite AR `entityId` MHLP→GNV-RE | Contaminates ageing, FX keys, journals, disputes; false consolidation | **Forbidden** without separate migration approval |
| Rewrite CDM published `entityId` | Breaks reconciliations, publications, analyst sources | **Forbidden** in c2 |
| Change match only at validate time going forward | New imports get canonical ids; old rows unchanged | **Preferred** |
| Display-time resolve only | Zero ledger impact; dual codes visible | **Safe first step** |
| FND-05 AR→GL using raw MHLP while Fin CoA is GNV | Dual books / wrong entity on journals | **Block FND-05** until resolve policy stable |

**Migration-safety rule (carry forward):** any future remapping job needs dry-run, approval token, idempotent updates, rollback id list (spec §9).

---

## 7. Recommendations — FND-03c2 and FND-03c3

### FND-03c2 — Validate + label (recommended next implementation slice)

**Goal:** Make CDM validation and AR **presentation** honour approved aliases **without** rewriting history.

| Work item | Detail |
|-----------|--------|
| C2-1 | `IntegrationService.context`: load approved aliases for workspace=`tenantId`; inject into entity match context **or** pre-resolve via `EntityAliasService.resolve` before `matchRecord` |
| C2-2 | Fail validation on `unmapped` / `ambiguous` for transactional imports; do not auto-create Bud entities |
| C2-3 | Prefer approved Bud aliases over import-link aliases when both exist (document precedence) |
| C2-4 | AR UI helper: show canonical id + “Unmapped” badge when resolve ≠ approved/canonical |
| C2-5 | Tests: MHLP unmapped blocks GL line import; approved MHLP→**Meridian Bud entity** (not GNV-RE) allows import; WS isolation |
| C2-6 | **Still no** MHLP→GNV-RE seed; still no AR row updates |

**Exit:** New CDM imports cannot publish unknown entities silently; AR screens disclose unmapped codes; ledgers untouched.

### FND-03c3 — Operational guards + optional Meridian registry (after c2 + product decision)

| Work item | Detail |
|-----------|--------|
| C3-1 | FND-03d decision: seed Meridian legal entities in Bud **or** keep CDM-only |
| C3-2 | Optional hard guard: block AR invoice **create/post** when entity unmapped (flagged setting) |
| C3-3 | ROS soft-ref warn when RosService present on branch |
| C3-4 | Analyst / EI scope: resolve entity filters through alias service |
| C3-5 | Explicitly **exclude** bulk historical rewrite and FND-05 posting |

**Do not** start FND-05 until: (a) c2 live, (b) entity mode per legal entity documented (ops vs import), (c) bridge consumes **canonical** ids only.

---

## Decision table (c1 exit)

| Matter | Finding | Needs business approval | Needs technical approval | Impl authorised? |
|--------|---------|-------------------------|--------------------------|------------------|
| CDM uses separate master | Verified | — | — | — |
| AR raw entityId | Verified | — | — | — |
| Alias service unwired to CDM/AR | Verified gap | — | — | — |
| MHLP ≠ GNV-RE default | Locked | Confirm still | — | — |
| FND-03c2 scope | Recommended above | Yes | Yes | **No** until you say |
| FND-03c3 scope | Recommended above | Yes (esp. 03d) | Yes | **No** |
| Historical rewrite | Not recommended | Required if ever | Required | **No** |
| FND-05 | Blocked | — | — | **No** |

---

## Files inspected (non-exhaustive)

`matching.ts`, `validate.ts`, `service.ts` (master/context/toRecord), `master.ts`, `categories.ts`, `ar/engine/{types,analytics,importer,billing,ledger}.ts`, `entityAliasService.ts`, `entityAliasTypes.ts`, `unmappedEntityScan.ts`, `EntityAliasAdminPage.tsx`, FND-03 design/spec docs.
