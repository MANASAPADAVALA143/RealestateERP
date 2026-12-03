# Car Rental OS — M1 Acceptance Record

**Status:** Technical acceptance **PASS** (live authenticated UI smoke **BLOCKED** without credentials)  
**Date:** 3 Dec 2026 (Asia/Calcutta)  
**PR:** https://github.com/MANASAPADAVALA143/RealestateERP/pull/5 (merged)  
**Merge commit on `main`:** `17dfd6d40185873e4e85c8cacb063d67843337b4`  
**Merged by:** MANASAPADAVALA143 · **Merged at:** 2026-12-03 22:14 IST  

## M1 scope (merged)

- Isolated `/car-rental-os/*` module and shell
- Vehicle owner onboarding and fleet registration
- Fixed monthly owner rent agreements
- Owner settlement calculations (fixed rent; no revenue share)
- Vehicle expenses and profitability
- Finance dashboard (demo)
- Document intelligence placeholder
- Group CFO navigation entry (“Car Rental OS”)
- Local demo storage only (`localStorage` prefix `car-rental-os:v1:{workspaceId}`)

## Gate evidence

| Gate | Result | Evidence |
|------|--------|----------|
| CI | PASS | PR #5: all required checks green before merge; main SHA Vercel status success |
| Isolation | PASS | Diff `208797d..17dfd6d` does **not** touch `src/rental-os/**`, `db/`, or `supabase/migrations` |
| Navigation (routes) | PASS | Sibling routes `/car-rental-os` (`CarRentalOsShell`) and `/rental-os` (`RentalOsShell`) in `src/App.tsx`; AppShell link added |
| Storage | PASS | Dedicated `car-rental-os:v1:` localStorage keys; seed/workspace scoped |
| Finance non-contamination | PASS | No imports of `ArService`, property AR pages, `ros` schema, or `getAdapter` from `src/car-rental-os/**` |
| Build / regression | PASS | On main: `npm test` **33/33**; `npm run build` success |
| Live UI click-through | BLOCKED | Preview SSO + app AuthGuard login wall; no credentials used or requested |

## Regression summary (post-merge on main)

```
npm test     → 33 pass / 0 fail
npm run build → tsc --noEmit && vite build OK
```

Car Rental unit coverage includes: fixed rent payable, deductions, period coverage, settlement notes (no revenue share), profitability math, company-owned zero owner rent, workspace seed key.

## Holds (unchanged)

1. No production DB, authentication or RLS changes  
2. No live OCR or external integrations  
3. No ledger postings into property AR/FIN  
4. No changes to existing property Rental OS  
5. No production deployment without separate approval  

## UX sign-off (optional remaining)

After workspace sign-in, confirm:

1. Command Center → **Car Rental OS** opens `/car-rental-os`  
2. Owners → Vehicles → Agreements → Settlements → Profitability  
3. `/rental-os` still opens property Rental OS independently  
4. Security hold banner visible; Reset demo data works locally  

## Closing M1

Technical M1 is accepted on merge + evidence above. Treat authenticated UI as **human follow-up** when credentials are available. **Do not start M2** until separately authorised.

See also: `docs/car-rental-os/M2_SCOPE_DRAFT.md`
