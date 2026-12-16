# FND-05 — AR → GL Bridge Implementation Report  
## 16 December 2026 (Asia/Calcutta)

**Authorisation:** `FND-05 implementation authorised`  
**Architecture:** FND-04 H1 · FND-05 G1  
**Scope:** `fnd-05-scope-and-acceptance.md`  
**Branch:** `cursor/fnd-05-ar-gl-bridge-1aef`

---

## Delivered

| Item | Status |
|------|--------|
| Bridge setting default **off** | Done |
| Per-entity `import-ledger` (default) / `ops-ledger` | Done |
| Explicit AR key → Fin code map | Done |
| Dry-run (no Fin write) | Done |
| Human approve + period-safe post | Done |
| Idempotent link `workspace + arJournalId` | Done |
| `needs_repair` retry | Done |
| AR reversal → Fin reversal | Done |
| Fin `JournalEntry.entityId` on bridged posts | Done |
| IndexedDB v10 bridge stores | Done |
| Refuse server / document-bag adapters | Done |
| Operator UI `/estate/ar/bridge` | Done |
| Agent approve/post refused | Done |
| Local demo workspace stays on IndexedDB when Supabase env is a placeholder | Done |

AR ledger maths and stored AR `entityId` / journal lines are unchanged.

**FND-06 must honour** each entity’s ops-ledger / import-ledger mode so EI does not double-count. FND-06 KPI formulas were **not** changed in this PR.

---

## Acceptance

| ID | Result |
|----|--------|
| AC-01 … AC-17 | Pass — `tests/fnd-05-ar-gl-bridge.test.ts` |
| AC-18 | This report. FND-06 must honour per-entity ops-ledger vs import-ledger. |
| AC-19 | Pass — existing AR / Fin / FND-03 / FND-03d suites in `npm test` |
| AC-20 | Pass — `tsc --noEmit` and `npm test` (109 tests) |

Operator UI check on local IndexedDB: `/estate/ar/bridge` loads with the bridge **off**; enabling does not post; entities default to import-ledger; dry-run of sample journal JE-00001 maps AR `1010` → Fin `1001` and AR deposits `2200` → Fin `2100`, balanced, with no Fin journal written. Approve stays blocked while the covering Fin period is Closed.

---

## Exclusions honoured

- Bridge remains **off** until an operator enables it  
- No auto-post  
- No cloud `ar.*` or document-bag GL  
- No production migration / SEC  
- No MHLP→GNV-RE  
- No AR history rewrite  
- No FND-06 KPI rewrite  

---

## Key files

- `src/bridge/bridgeService.ts` · `types.ts` · `hooks.ts` · `ui/BridgePage.tsx`  
- `src/integrations/service/storage.ts` (v10)  
- `src/fin/types.ts` · `finService.ts` (`postJournalIfPeriodOpen`)  
- `tests/fnd-05-ar-gl-bridge.test.ts`  
