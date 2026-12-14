# FND-01 Implementation Report  
## Workspace-safe Fin / Bud / Ops service factories

**Date:** 14 December 2026 (Asia/Calcutta)  
**Baseline:** `6dbdaaa` (Phase 0.5 design on `main`)  
**Scope authorised:** FND-01 only

---

## Changes

| File | Change |
|------|--------|
| `src/lib/workspaceServiceCache.ts` | **New** — workspace+adapter keyed cache; rejects empty workspaceId |
| `src/fin/finService.ts` | Replaced sticky singleton with cache |
| `src/bud/budService.ts` | Same |
| `src/ops/opsService.ts` | Same; removed default Meridian param (caller must pass id) |
| `src/ops/hooks.ts` | Removed duplicate sticky `_svc`; uses `getOpsService` |
| `src/analytics/hooks.ts` | `opsSvc` / `finSvc` accept optional workspaceId; use `getOpsService` |
| `tests/fnd-01-workspace-service-isolation.test.ts` | **New** — alternate two workspaces; prove isolation |
| `package.json` | `npm test` uses `--experimental-transform-types` (Node 22) |

---

## Verification

| Check | Result |
|-------|--------|
| `npm test` | **61 pass / 0 fail** (incl. 7 FND-01 cases) |
| `tsc --noEmit` / `npm run build` | **Pass** |

---

## Not in this slice

FND-02 Auth membership · FND-03 aliases · AR→GL · migrations · AI agents · Car Rental OS
