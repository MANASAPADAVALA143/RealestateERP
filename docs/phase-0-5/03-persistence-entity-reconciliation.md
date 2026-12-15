# Phase 0.5.3 — Persistence & Entity Identity Reconciliation  
## Design only · 14 December 2026 (Asia/Calcutta)

> **FND-04 update:** Decision assessment (options H1–H4, dual-adapter risk, ROS→`ros.*` lock) lives in `fnd-04-persistence-adr-assessment.md`. Entity alias SoR is Bud (FND-03 / 03d). This file remains the original design baseline.

---

## 1. Persistence split **[Verified]**

| Store | Mechanism | Modules | Isolation |
|-------|-----------|---------|-----------|
| **A. IndexedDB** | `StorageAdapter` stores (`fin_*`, `ar_*`, `bud_*`, `ros_*`, `ops_*`, `alerts`, integration jobs) | Local / demo primary | App-enforced workspace fields; **no RLS** |
| **B. Typed Postgres** | `ar.*`, `ros.*` migrations; RPCs | Cloud target for AR/ROS | RLS / `has_access` when Phase 0.5 security live |
| **C. Document bag** | `estatecfo_records` via Supabase adapter | Generic cloud fallback | Workspace column + RLS (when live) |
| **D. Static demo** | `lib/demoData`, `estate/lib/demoData` | Group / Estate UI | None |

**Unresolved in audit:** whether production has typed Fin/Bud tables (likely **no** — Fin/Bud cloud = C).

---

## 2. Target persistence strategy

| Horizon | Design |
|---------|--------|
| **Now (design)** | Treat A as active SPA SoR for Fin/Bud/ROS/Ops; B for AR when cloud configured; C only as transitional for modules without typed schema |
| **Next (impl gated)** | Prefer **typed tables** for any module agents will cite; avoid growing C for new finance entities |
| **ROS** | Keep RosService API; cloud adapter should target `ros.*` (ADR), not `estatecfo_records` |
| **Fin/Bud** | Either typed `fin.*` / `bud.*` migrations (separate schema ADR) **or** remain IDB-only until cloud programme |

Do **not** apply production migrations in this phase.

---

## 3. Entity identity drift **[Verified]**

| Vocabulary | Examples | Owner today |
|------------|----------|-------------|
| Bud LegalEntity ids | `GNV-RE`, `GNV-PROP`, `GNV-INFRA` | Bud registry |
| ROS property `entityId` | Soft strings aligned to GNV-* in seed | Soft ref |
| AR sample / books | `MHLP`, other demo codes | AR settings / imports |
| Realestate portfolio | `austin`, `meridian` | Separate product surface |
| Workspace | `meridian-ventures` | Auth / seeds |

**Risk:** Consolidation and agents join on `entityId` string and mix portfolios.

---

## 4. Reconciliation design

### E-ID-1 — Canonical Legal Entity Registry (design)

- **Candidate SoR:** Bud `LegalEntity` **or** promoted `entity_master` CDM + Bud — pick one in implementation ADR.  
- **Recommendation:** Bud registry as **application registry**; CDM `entity_master` imports must **map into** Bud ids (or explicit alias table), not invent parallel ids.  
- AR `entityId` must resolve via a **workspace-scoped alias map** with human approval; no silent rename of historical AR rows without migration plan.  
- **Do not** treat `MHLP` (Meridian Holdings LP) and `GNV-RE` (Gnanova Real Estate Pvt Ltd) as the same entity without verified legal evidence — see `fnd-03-entity-alias-implementation-spec.md`.

### E-ID-2 — Alias table (logical)

| Column | Purpose |
|--------|---------|
| workspace_id | Tenancy |
| canonical_entity_id | Bud (or chosen) id |
| alias | External / AR / import code |
| source_system | ar_demo, qbo, excel, … |
| status | proposed / approved / rejected |
| approved_at / by | Audit |

### E-ID-3 — Property identity

- Operational: RosService ids.  
- CDM property codes map via import matching (existing `matching.ts`) — **no** merge with `/gnanova/realestate` austin/meridian without explicit decision (already excluded in W2-P3).

### E-ID-4 — Persistence reconciliation checklist (ops)

Before cloud cutover for any module:

1. Export IDB workspace snapshot.  
2. Diff counts vs Postgres.  
3. Verify workspace_id on every row.  
4. Verify entity aliases approved.  
5. Dual-run read-only EI against both paths.  
6. Cut reads; then writes — never the reverse.

---

## 5. Acceptance criteria (future impl)

- [ ] Published entity alias map for demo workspace (even if empty + “unmapped” report).  
- [ ] AR analytics scope rejects unknown entity ids or labels them Unmapped.  
- [ ] RosService cloud path design doc points at `ros.*`, not document bag.  
- [ ] Fin/Bud cloud strategy ADR accepted before typed migrations.  
- [ ] No production migration applied under this design approval alone.
