# Car Rental OS — M2 Scope Draft (FROZEN / NOT AUTHORISED)

**Status:** **FROZEN** — planning only; **do not implement** until explicit written approval  
**Depends on:** M1 **CLOSED** (`docs/car-rental-os/M1_ACCEPTANCE.md`)  
**Model:** Fixed monthly owner rent remains; **revenue sharing still out of first-release scope**  
**Explicitly out of bounds until approval:** bookings, customer KYC, customer rental agreements, customer billing, deposits, handover/return workflows

## Intent

Extend the isolated `/car-rental-os/*` module from owner/fleet/settlements into the **customer rental lifecycle** (booking → agreement → billing foundations), without touching property `/rental-os` or production AR/FIN ledgers.

## Proposed deliverables

| Priority | Deliverable | Must accomplish |
|----------|-------------|-----------------|
| M2-P0 | Customer management | Individual + corporate profiles; KYC/document metadata stubs |
| M2-P0 | Booking & availability | Vehicle availability calendar; conflict-free reservations; extensions stub |
| M2-P0 | Customer rental agreements | Generate/amend/track customer contracts (distinct from owner rent agreements) |
| M2-P0 | Customer billing foundation | Fixed monthly customer charges, advances, security deposits — **car-rental demo store only** |
| M2-P1 | Handover & return | Mileage, fuel, photos, damage checklist linked to the same rental record |
| M2-P1 | Collections stub | Payment allocation UI against car-rental invoices (still no property ledger posts) |

## Non-goals for M2

- Live OCR / WhatsApp / email / payment gateways (needs integration inventory + separate auth)
- Revenue-share owner settlements
- GPS / telematics / fleet intelligence agents
- Public marketplace / OTA / loyalty / mobile apps
- Production DB migrations, auth/RLS changes, or production deployment
- Any modification of `finreportaicommercial`, `stockaudit-main`, or property Rental OS

## Architecture constraints (carry forward)

- Keep `/car-rental-os/*` shell isolation
- Workspace-scoped data; prefer continuing local/demo storage unless a **rehearsal-only** schema is separately approved
- India and UAE currency/tax configuration flags
- Automated tests for booking conflicts, invoice/deposit math, and workspace isolation
- Security hold remains until explicitly lifted

## Suggested acceptance gates for a future M2 PR

1. CI green  
2. Property `/rental-os` and AR/FIN untouched  
3. Booking conflict tests pass  
4. Customer invoice/deposit calculations covered by unit tests  
5. No production deployment from the M2 PR alone  

## Approval line

M2 implementation starts only when the product owner explicitly authorises this milestone in writing.
