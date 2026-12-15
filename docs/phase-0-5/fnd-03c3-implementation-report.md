# FND-03c3 — Operational Guards & Scope Resolve  
## Implementation report · 15 December 2026 (Asia/Calcutta)

**Baseline:** `main` @ `50cccf3` (FND-03c2 / PR #16)  
**Branch:** `cursor/fnd-03c3-operational-guards-1aef`  
**Mode:** Implementation of authorised FND-03c3 only

---

## Scope delivered

| ID | Status | Notes |
|----|--------|-------|
| C3-1 | Decision documented | **Defer FND-03d** product Meridian Bud seed. Keep CDM Meridian catalog separate; operators may add Meridian legal entities + aliases manually. MHLP stays unmapped by default. |
| C3-2 | Done | AR setting `requireMappedEntity` (default **off**). When on, blocks manual invoice create and invoice post for unmapped/ambiguous entities; billing drafts skip unmapped leases. |
| C3-3 | Done | ROS demo soft-ref scan + warnings in Entity Alias unmapped tab (no RosService store on this build). |
| C3-4 | Done | Analyst entity scope expanded via Bud aliases (`expandEntityScope` + `entityMatchIds`). |
| C3-5 | Done | No historical rewrite; no FND-05 / journal GL bridge changes. |

## Exclusions (honoured)

- No bulk historical entity ID rewrites  
- No FND-05 AR→GL posting  
- No FND-03d product Meridian seed  
- No SEC / AI agents / Car Rental OS changes  
- No production deployment  

## Key files

- `src/ar/engine/types.ts` / `src/ar/service/arService.ts` / `src/ar/pages/SettingsPage.tsx`  
- `src/bud/entityScope.ts` / `src/bud/unmappedEntityScan.ts` / `src/bud/ui/EntityAliasAdminPage.tsx`  
- `src/integrations/engine/metrics.ts` / `src/integrations/pages/AnalystPage.tsx`  
- `tests/fnd-03c3-operational-guards.test.ts`

## Behaviour notes

- Guard is **opt-in** so Meridian sample AR and existing demos keep working until operators enable it.  
- When enabled, stored invoice `entityId` is still the source code (e.g. `MHLP`); only create/post is gated.  
- Analyst filter by alias includes published rows still stamped with the source code.
