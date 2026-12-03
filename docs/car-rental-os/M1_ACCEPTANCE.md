# Car Rental OS — M1 Acceptance Record

**Milestone status:** **CLOSED** — technically accepted  
**UX smoke:** **PENDING** (separate human sign-off; not a blocker for closing M1)  
**M2:** **NOT AUTHORISED** / frozen  

**Technical acceptance date:** 3 Dec 2026 (Asia/Calcutta)  
**Closed date:** 3 Dec 2026 (Asia/Calcutta)  
**Implementation PR:** https://github.com/MANASAPADAVALA143/RealestateERP/pull/5 (merged)  
**Acceptance docs PR:** https://github.com/MANASAPADAVALA143/RealestateERP/pull/6 (merged)  
**Merge commit on `main`:** `17dfd6d40185873e4e85c8cacb063d67843337b4`  
**Merged by:** MANASAPADAVALA143 · **Merged at:** 2026-12-03 22:14 IST  

## M1 scope (closed)

- Isolated `/car-rental-os/*` module and shell
- Vehicle owner onboarding and fleet registration
- Fixed monthly owner rent agreements
- Owner settlement calculations (fixed rent; no revenue share)
- Vehicle expenses and profitability
- Finance dashboard (demo)
- Document intelligence placeholder
- Group CFO navigation entry (“Car Rental OS”)
- Local demo storage only (`localStorage` prefix `car-rental-os:v1:{workspaceId}`)

## Final acceptance table

| Acceptance area | Status |
|-----------------|--------|
| Merge to `main` | PASS |
| Main commit `17dfd6d` | Verified |
| CI | PASS |
| Tests | 33/33 PASS |
| Build | PASS |
| Module isolation | PASS |
| Local storage isolation | PASS |
| Finance non-contamination | PASS |
| Authenticated UI click-through | BLOCKED (UX caveat — pending human smoke) |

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

## Outstanding UX verification (non-blocking)

Keep as a **separate UX sign-off** item — does not reopen M1:

1. Command Center → **Car Rental OS** opens `/car-rental-os`  
2. Owners → Vehicles → Agreements → Settlements → Profitability  
3. `/rental-os` still opens property Rental OS independently  
4. Security hold banner visible; Reset demo data works locally  

## Closure decision

M1 is **technically accepted and closed** based on merge + CI + isolation + build/test evidence.  
Authenticated human smoke remains pending and is tracked separately.  

**Do not begin M2** (bookings, customer KYC, customer rental agreements, customer billing, deposits, handover/return) until explicitly authorised.

See also: `docs/car-rental-os/M2_SCOPE_DRAFT.md` (frozen / not authorised)
