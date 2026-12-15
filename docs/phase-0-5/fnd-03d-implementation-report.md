# FND-03d — Meridian Bud Product Seed (Option A)  
## Implementation report · 15 December 2026 (Asia/Calcutta)

**Authorisation:** `I SELECT OPTION A AND AUTHORISE FND-03d IMPLEMENTATION.`  
**Baseline:** `main` @ assessment merge (PR #18)  
**Branch:** `cursor/fnd-03d-meridian-bud-seed-1aef`

---

## Decision locked

| Item | Decision |
|------|----------|
| Option | **A** — seed Meridian into Bud |
| Meridian entities | `RCP`, `MHLP`, `MCL`, `BRL`, `CCL`, `SLH` |
| Identity | `id = code` |
| Gnanova | Preserved (`GNV-RE`, `GNV-PROP`, `GNV-INFRA`) |
| `portfolioTag` | **Not added** — field absent from `LegalEntity` schema; use `consolidationGroup` |
| Historical rewrites | **Prohibited** (none performed) |
| Cross-portfolio aliases | **Never** auto-created; MHLP ≠ GNV-RE |
| FND-05 / SEC | Not in scope |

---

## Delivered

1. **`src/bud/defaultLegalEntities.ts`** — catalog of Gnanova + Meridian default rows (demo placeholders noted in Meridian `notes`).
2. **`BudService.seedDefaultEntities()`** — additive, idempotent insert-by-id; skips existing rows (does not overwrite operator edits); creates **no** aliases.
3. **Tests** — `tests/fnd-03d-meridian-bud-seed.test.ts` (six Meridian + three Gnanova, idempotence, additive fill, portfolio separation, no MHLP→GNV-RE, workspace isolation).
4. **Test helper** — `seedMeridianBudEntities` now uses the product Meridian catalog (still available for suites that seed Meridian without full product seed).

---

## Behaviour after seed

| Source | Bud resolve | AR label | CDM transactional import |
|--------|-------------|----------|---------------------------|
| `MHLP` | approved → `MHLP` | Mapped | Allowed (canonical hit) |
| `GNV-RE` | approved → `GNV-RE` | Mapped | Allowed |
| Unseeded workspace B | unmapped | Unmapped | Blocked |

Existing AR/CDM stored `entityId` strings are unchanged.

---

## Exclusions (honoured)

- No historical entity-id rewrite  
- No FND-05 AR→GL bridge  
- No SEC / Auth / FND-02 workspace split  
- No `portfolioTag` schema change  
- No automatic MHLP→GNV-RE (or any cross-portfolio) alias  
