# FND-03d — Meridian Legal Entity Product Decision  
## Read-only assessment · 15 December 2026 (Asia/Calcutta)

**Baseline inspected:** live GitHub `main` @ `7170871` (FND-03c3 merged)  
**Mode:** Business + technical decision assessment only  
**Authorised (assessment):** Read-only · **No seed data · no code · no migrations · no historical rewrites · no FND-05**

> **Update:** Option A was selected and FND-03d **implementation** authorised separately. See `fnd-03d-implementation-report.md`.

Legend: **[Verified]** · **[Risk]** · **[Option]** · **[Recommendation]**

---

## Executive verdict

Two demo portfolios share workspace `meridian-ventures` but use **disjoint legal-entity vocabularies**:

| Portfolio | Codes | Where they live today |
|-----------|-------|------------------------|
| **Gnanova** | `GNV-RE`, `GNV-PROP`, `GNV-INFRA` | Bud seed + Rental OS soft refs |
| **Meridian** | `MHLP`, `RCP`, `MCL`, `BRL`, `CCL`, `SLH` | CDM `baseEntities` + AR sample books + Real Estate demo |

After FND-03c2/c3, Bud is the **canonical resolve gate**. Meridian codes are therefore **unmapped by default** unless someone manually creates Bud entities and approved aliases. That is correct for identity safety, but it leaves the Meridian demo path half-governed: CDM imports fail without a Bud row; AR labels show Unmapped; the opt-in AR create/post guard blocks Meridian ops if enabled.

**Recommendation:** Adopt **Option A — Seed Meridian as first-class Bud legal entities** (same codes as CDM/AR: `MHLP`…), with **self-identity** (id = code), **no** `MHLP→GNV-RE` alias, optional `portfolioTag`, and **no** historical AR/CDM rewrites. Implementation remains **blocked** until you explicitly authorise an FND-03d implementation slice.

---

## 1. Current state **[Verified]**

### 1.1 Bud registry (product seed)

`BudService.seedDefaultEntities()` creates only Gnanova entities when the workspace entity list is empty:

- `GNV-RE` — Gnanova Real Estate Pvt Ltd (INR, India)  
- `GNV-PROP` — Gnanova Properties LLP  
- `GNV-INFRA` — Gnanova Infrastructure Ltd (holding)

Triggered from Bud UI hooks (`useEntities`). **No Meridian rows.**

### 1.2 CDM / integrations master

`integrations/service/master.ts` `baseEntities` (for `DEFAULT_TENANT` = `meridian-ventures`):

| Code | Legal name (CDM) | Role in samples |
|------|------------------|-----------------|
| `RCP` | Ridgeline Capital Partners | Parent in entity_master samples |
| `MHLP` | Meridian Holdings LP | Primary operating / AR / GL demo entity |
| `MCL` | Meridian Construction LLC | Catalog |
| `BRL` | Bluestone Rentals LLC | AR + GL multi-entity |
| `CCL` | Crestview Commercial LLC | AR + GL (EUR demo) |
| `SLH` | Summit Land Holdings LLC | GL multi-entity |

Properties in `baseProperties` carry `entityId: "MHLP"` for Meridian assets.

### 1.3 AR subledger

Sample portfolio (`ar/service/sample.ts`) stamps tenants/leases/invoices with `MHLP`, `BRL`, `CCL`. Historical rows are **not** rewritten by c2/c3. Presentation shows Unmapped unless Bud resolves. `requireMappedEntity` defaults **off**.

### 1.4 Rental OS

Demo properties/tenants soft-ref `GNV-*` only. FND-03c3 warns when those refs lack Bud resolve (they resolve once Gnanova seed runs).

### 1.5 Alias / gate behaviour after c2/c3

| Source code | Default Bud resolve | CDM transactional import | AR label | AR create/post (guard on) |
|-------------|---------------------|--------------------------|----------|---------------------------|
| `GNV-RE` | approved (canonical) | allowed | mapped | allowed |
| `MHLP` | **unmapped** | **blocked** | Unmapped | **blocked** |
| Approved `MHLP`→Meridian Bud id | approved | allowed (stamps canonical on **new** imports) | mapped / alias | allowed |
| `MHLP`→`GNV-RE` | **Forbidden by lock** unless separate legal approval | would falsely consolidate | — | — |

**Locked (unchanged):** do not equate MHLP with GNV-RE by default.

### 1.6 Workspace naming quirk **[Risk]**

Workspace / tenant id is `meridian-ventures`, while Bud seed is Gnanova and CDM/AR demo is Meridian. Operators can easily assume Meridian entities “belong” in Bud already; they do not.

---

## 2. Decision question

**Should Meridian legal entities become proper Bud `LegalEntity` rows (product seed or admin-created registry), or remain CDM-only string codes with optional manual aliases?**

This choice drives:

1. Whether Meridian CDM imports work out of the box after c2  
2. Whether AR can safely enable `requireMappedEntity` for Meridian demos  
3. Which entity ids FND-05 must post into Fin GL  
4. Consolidation / IC / Bud reporting boundaries between portfolios  

---

## 3. Options

### Option A — Seed Meridian as Bud legal entities **[Recommendation]**

**What:** Product seed (or first-run installer) upserts Bud entities for `RCP`, `MHLP`, `MCL`, `BRL`, `CCL`, `SLH` with **id = code**, names matching CDM `baseEntities`, USD / US form metadata, parent/holding flags as appropriate (`RCP` / `MHLP` holding-ish). Optional `portfolioTag: "meridian"` on those rows and `portfolioTag: "gnanova"` on GNV-*.

**Aliases:** Not required for exact code match (canonical hit). Do **not** create cross-portfolio aliases.

**Historical data:** Unchanged. Existing AR `entityId` = `MHLP` becomes **directly resolvable**.

| Pros | Cons |
|------|------|
| Aligns Bud SoR with CDM/AR Meridian demo | Two portfolios in one workspace need UI clarity |
| Unlocks CDM imports + optional AR guard without manual admin | Seed must stay workspace-safe and idempotent |
| FND-05 can resolve Meridian books to Bud ids | Slightly larger Bud catalog |
| Matches FND-03 spec “retain Gnanova and Meridian as separate legal entities” | Must never auto-link to GNV-* |

### Option B — Keep Meridian CDM-only; operators map manually

**What:** No Meridian Bud seed. Controllers use Entity Alias Admin to create Bud entities (any id) and approve `MHLP`→that id when needed.

| Pros | Cons |
|------|------|
| Zero product seed risk | Meridian CDM/AR remain broken or Unmapped until manual work |
| Forces explicit governance per environment | Demo UX regression after c2 (imports fail) |
| | FND-05 blocked or inconsistent for Meridian path |

### Option C — Split workspaces (Meridian vs Gnanova)

**What:** Separate workspace ids; Meridian workspace seeds Meridian Bud entities only; Gnanova workspace seeds GNV-*.

| Pros | Cons |
|------|------|
| Clean tenancy / consol boundary | Large Auth/FND-02 dependency; out of 03d scope |
| Avoids dual portfolio confusion | Demo currently single `meridian-ventures` |

**Not recommended as the FND-03d deliverable** — defer to FND-02 / org model.

### Option D — Retire Meridian demo; standardise on GNV-*

**What:** Migrate samples/fixtures/UI copy to Gnanova-only.

| Pros | Cons |
|------|------|
| Single vocabulary | Large rewrite of CDM fixtures, AR sample, Real Estate surfaces |
| | Violates current “retain both portfolios” design lock unless business reverses it |

**Not recommended** without explicit product reversal of the dual-portfolio decision.

---

## 4. Impact if Option A is later implemented

| Area | Impact | Rewrite history? |
|------|--------|------------------|
| Bud seed | Add Meridian entities when empty **or** additive upsert by id | No |
| CDM validate | `MHLP` etc. resolve as canonical | New imports only |
| AR labels | Unmapped badge clears for Meridian codes | No |
| AR `requireMappedEntity` | Can be demoed safely for Meridian | No |
| Alias admin | Fewer “propose MHLP” chores for exact codes | No |
| FND-05 | Bridge uses Bud resolve → Meridian Bud id | Design only until FND-05 authorised |
| Consolidation | Meridian and Gnanova remain **separate** legal persons in same workspace | N/A |

**Still forbidden without separate approval:** bulk remapping historical AR/CDM ids; `MHLP→GNV-RE`; production deploy of seeds as “real” legal records.

---

## 5. Proposed Meridian Bud catalog (if Option A approved later)

| id / code | Name | Suggested type | Currency | Holding? | Parent (soft) |
|-----------|------|----------------|----------|----------|---------------|
| `RCP` | Ridgeline Capital Partners | Other / Partnership | USD | Yes | — |
| `MHLP` | Meridian Holdings LP | Partnership | USD | Yes | RCP |
| `MCL` | Meridian Construction LLC | Other | USD | No | RCP |
| `BRL` | Bluestone Rentals LLC | Other | USD | No | RCP |
| `CCL` | Crestview Commercial LLC | Other | USD | No | RCP |
| `SLH` | Summit Land Holdings LLC | Other | USD | No | RCP |

Names/codes taken from CDM `baseEntities` **[Verified]**. Legal form / registration / tax ids are **demo placeholders** only — mark as such in seed notes if implemented.

Parent links: Bud today has `consolidationGroup` / `isHoldingCompany`, not a hard FK parent field — document parent in notes or consolidationGroup string (`Meridian Ventures Group`) rather than inventing schema in 03d.

---

## 6. Decision table (assessment exit)

| Matter | Finding | Needs business approval | Needs technical approval | Impl authorised? |
|--------|---------|-------------------------|--------------------------|------------------|
| MHLP ≠ GNV-RE | Locked | Confirm still | — | — |
| Dual portfolios retained | Spec intent | Confirm | — | — |
| Option A seed Meridian into Bud | **Selected** | Yes (done) | Yes (done) | See implementation report |
| Option B CDM-only | Viable but poor UX post-c2 | Yes | Yes | **No** |
| Option C workspace split | Defer to FND-02 | Yes | Yes | **No** |
| Option D retire Meridian | Not recommended | Would reverse prior lock | Yes | **No** |
| Historical rewrite | Forbidden | Required if ever | Required | **No** |
| FND-04 / FND-05 | After 03d decision | — | — | **No** |
| SEC | Separate programme | — | — | **No** |

---

## 7. Recommended sequence (unchanged)

1. **Accept or reject Option A** (this assessment).  
2. If accepted → authorise **FND-03d implementation** (seed + tests + report only; still no history rewrite).  
3. **FND-04** persistence ADR against current architecture.  
4. **FND-05** AR→GL only when Bud resolve covers the operating entities you post.  
5. **SEC** as separate production gate.

Do not start FND-04/05/SEC in parallel with an undecided Meridian registry.

---

## 8. Immediate ask

Please choose one:

1. **Approve Option A** for a future FND-03d **implementation** authorisation (seed Meridian Bud entities).  
2. **Approve Option B** (remain CDM-only; document operator runbook).  
3. **Request Option C/D** analysis deeper / different decision.

This document itself does **not** authorise seed or code.

---

## Files inspected (non-exhaustive)

`budService.ts` seed · `integrations/service/master.ts` · `categories.ts` samples · `ar/service/sample.ts` · `budEntityGate.ts` / validate gate · `arService` `requireMappedEntity` · `unmappedEntityScan` ROS · FND-03 / c1 / c2 / c3 docs · `04-ar-to-gl-integration.md`
