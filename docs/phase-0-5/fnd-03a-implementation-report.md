# FND-03a Implementation Report  
## Legal Entity Alias Registry — types, store, service, tests

**Date:** 14 December 2026 (Asia/Calcutta)  
**Baseline:** `main` @ `dc95f71` (FND-03 design) · live GitHub checkout (not ZIP)  
**Scope:** FND-03a only · No UI · No CDM/AR wiring · No FND-05 / SEC / AI / CRO

---

## Changes

| File | Change |
|------|--------|
| `src/integrations/service/storage.ts` | Add `entity_aliases` to Bud stores; IndexedDB **v9** |
| `src/bud/entityAliasTypes.ts` | **New** — alias / resolve / unmapped types |
| `src/bud/entityAliasService.ts` | **New** — propose / approve / reject / resolve / listUnmapped + FND-01 factory |
| `tests/fnd-03a-entity-alias-service.test.ts` | **New** — T1–T7 + safeguards |
| `docs/phase-0-5/fnd-03a-implementation-report.md` | This report |

---

## Behaviour locks verified

- Bud `LegalEntity` remains canonical.  
- Aliases are workspace-scoped; WS_A approval does not resolve in WS_B.  
- Only `approved` aliases resolve (besides direct Bud id/code hits).  
- Duplicate non-rejected aliases blocked.  
- `MHLP` is **unmapped** by default; MHLP→GNV-RE is **not** seeded.  
- `listUnmapped` reports source ids without rewriting records.

---

## Verification

| Check | Result |
|-------|--------|
| FND-03a + full suite | **71 pass / 0 fail** |
| `tsc` + `npm run build` | **Pass** |

---

## Outstanding risks / follow-ons

| Risk | Notes |
|------|-------|
| Bud entity `id` is global IDB key | Two workspaces cannot share the same entity primary key in one browser DB — pre-existing; alias tests use distinct ids |
| No UI yet | FND-03b |
| CDM/AR not wired | FND-03c |
| Meridian Bud seed entities | FND-03d (product decision) |
| Cloud typed table | Deferred; Supabase document bag can store `entity_aliases` by store_name if cloud path used |

---

## Not changed

FND-05 · SEC · AI agents · Car Rental OS · Auth (FND-02) · historical entityId rewrites
