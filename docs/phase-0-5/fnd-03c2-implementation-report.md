# FND-03c2 — CDM Validation & AR Entity Labelling  
## Implementation report · 14 December 2026 (Asia/Calcutta)

**Baseline:** `main` @ `20be526` (PR #15 / FND-03b)  
**Branch:** `cursor/fnd-03c2-cdm-ar-entity-labelling-1aef`  
**Mode:** Implementation of authorised C2-1…C2-6 only

---

## Scope delivered

| ID | Status | Notes |
|----|--------|-------|
| C2-1 | Done | `IntegrationService.context` builds `budEntityGate` from workspace=`tenantId` |
| C2-2 | Done | Transactional `entity_id` fails on Bud `unmapped` / `ambiguous` |
| C2-3 | Done | `mergeBudAliasesOverCdmLinks` + Bud gate precedence over import-link aliases |
| C2-4 | Done | `EntityLabel` + `useEntityDisplays` on AR invoice / lease / tenant registers |
| C2-5 | Done | `tests/fnd-03c2-cdm-ar-entity-labelling.test.ts` (+ acceptance suites seeded for Meridian) |
| C2-6 | Done | Default Bud (GNV only) leaves MHLP unmapped; no MHLP→GNV-RE seed |

## Exclusions (honoured)

- No historical AR/CDM/journal `entityId` rewrites  
- No AR create/post guard  
- No GL posting / FND-05  
- No FND-03c3 / FND-03d product Meridian seed  
- No SEC / AI / Car Rental OS changes  
- No production deployment  

---

## Behaviour

### CDM validate

For non-`entity_master` imports with `entity_id`:

1. Resolve via Bud (canonical id/code **or** **approved** alias).  
2. `unmapped` → `entity_unmatched` error.  
3. `ambiguous` → `entity_ambiguous` error.  
4. `approved` → match stamps `masterId` = Bud `canonicalEntityId` (import-link alone is insufficient).  

`entity_master` continues to use CDM `matchRecord` only (no auto Bud create).

### AR presentation

Stored `entityId` strings are unchanged. UI shows raw id plus Unmapped / Ambiguous badge, or canonical code/name when mapped.

### Tests

Acceptance CDM suites that use Meridian codes call **test-only** `seedMeridianBudEntities` (canonical Bud rows with codes MHLP/BRL/…). That is **not** FND-03d product seeding.

---

## Key files

- `src/bud/budEntityGate.ts`  
- `src/integrations/engine/validate.ts`  
- `src/integrations/service/service.ts`  
- `src/ar/ui/{entityLabels.ts,kit.tsx}` + invoice/lease/tenant pages  
- `tests/fnd-03c2-cdm-ar-entity-labelling.test.ts`  
- `tests/helpers/meridianBudSeed.ts`  
- `docs/phase-0-5/fnd-03c1-integration-audit.md` (prior read-only audit)

---

## Next (not authorised)

FND-03c3 / FND-03d (product Meridian registry, optional AR post guard) · FND-05 remains blocked until canonical resolve is stable on the bridge.
