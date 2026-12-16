# FND-06 — EI Read Aggregators Assessment  
## Read-only assessment · 16 December 2026 (Asia/Calcutta)

**Baseline inspected:** live GitHub `main` @ `29dfe71` (FND-05 G1 bridge merged)  
**Mode:** Read-only findings and recommendations  
**Authorised:** Assessment only · **No KPI code · no formula rewrite · no demoData removal · no SEC · no cloud cutover · bridge remains OFF by default**

Legend: **[Verified]** · **[Risk]** · **[Option]** · **[Recommendation]**

**Locked inputs (do not reopen here):**

| Lock | Source |
|------|--------|
| One fact, one owner; missing source → incomplete, never a fabricated number | Design 02 |
| EI must set ops-ledger vs import-ledger per legal entity; mixing both without reconciliation is a defect | Design 04 §6 |
| H1: IndexedDB is the active SPA SoR; document bag is not GL | FND-04 |
| G1 bridge default OFF; missing entity mode = `import-ledger`; MHLP ≠ GNV-RE | FND-05 |
| FND-06 must honour per-entity mode so EI does not double-count | FND-05 implementation report |
| Car Rental OS frozen | Backlog G8 |

---

## 1. Purpose

Answer, from the live tree:

1. Which executive / portfolio reads exist today, and which source each one uses.  
2. Whether those reads honour the SoR map, freshness, and incomplete-state rules.  
3. Whether FND-05 entity modes are consumed anywhere.  
4. Where AR, Fin, and CDM figures can double-count the same economic fact.  
5. Which implementation option, if later authorised, should be chosen.

This document does **not** authorise FND-06 coding.

---

## 2. What FND-06 is

Backlog FND-06: **EI read aggregators honour SoR map + freshness (no demoData).**  
Acceptance sketch: KPI incomplete when CDM empty; `demoData` not used.

After FND-05, FND-06 also has a second mandatory job: **consume each legal entity’s `ops-ledger` / `import-ledger` mode** so AR subledger activity and bridged Fin journals are not added together.

FND-06 is a **read** slice. It must not post journals, rewrite AR history, enable the bridge, or change AR maths.

---

## 3. Live read surfaces

### 3.1 Surfaces that already follow a SoR rule

| Surface | Path | Source today | Notes |
|---------|------|--------------|--------|
| AR operational dashboard and embeds | `/estate/ar`, `ArGroupSummary` on `/` and `/receivables` | `ArService` book via `kpis()` | **[Verified]** Uses posted AR invoices, computed outstanding, FX to group currency, entity scope. Empty book shows an empty state, not a fake total. |
| Imported portfolio KPIs | `ImportedDashboardKpis` on `/gnanova/realestate/dashboard` | Published CDM | **[Verified]** `portfolioKpis` returns `value: null` plus a `missing` reason when the category is unpublished. Source line includes import job and age. |
| Fin operational screens | `/rental-os/finance/*` | `FinService` | **[Verified]** AP, journals, P&L, trial balance read Fin stores. These are operational books, not mixed EI. P&L is workspace-wide and does **not** filter `JournalEntry.entityId`. |
| Rental OS alerts centre | `/rental-os/alerts` | IndexedDB scan | **[Verified]** Scans AR/Fin/Ops stores. Not `lib/demoData`. |

### 3.2 Surfaces that still present fabricated or mixed figures

| Surface | Path | Source today | Finding |
|---------|------|--------------|---------|
| CEO Dashboard | `/` | `lib/demoData` group KPIs **plus** live `ArGroupSummary` | **[Verified]** Total revenue, EBITDA, assets, and debt come from the Agarwal demo book. The page lede names the Agarwal Group; the KPI cards themselves have no “sample data” banner. The receivables panel underneath is live AR, labelled with as-of date and group currency. Two books sit on one page. |
| Group Receivables | `/receivables` | `lib/commandData` **plus** live `ArGroupSummary` | **[Verified]** The page says the overdue book is illustrative demo data for other businesses. Summary cards are still hardcoded (`₹1.84 Cr`, `₹74 L`, `₹1.12 Cr`). The live AR panel sits above that demo book. |
| Cash / statements / companies / estate pages | `/cash`, `/statements`, `/companies`, `/estate/*` | `lib/demoData` or `estate/lib/demoData` | **[Verified]** Presentation-only demo books. Design 02 already marks these as not agent sources. |
| Gnanova real-estate dashboard | `/gnanova/realestate/dashboard` | CDM imported KPIs **plus** `realestate/data` static KPIs | **[Verified]** Imported panel can show incomplete. Static cards still show sample assets, liabilities, and net worth beside it. |
| App shell alert badge | sidebar | `lib/demoData` alerts | **[Verified]** Distinct from the live `/rental-os/alerts` scan. |

### 3.3 Rental OS analytics — claimed live, not SoR-correct

`src/analytics/hooks.ts` reads IndexedDB stores directly. It does not call `ArService`, `FinService` reports, CDM metrics, or bridge entity modes. Workspace is hardcoded to `meridian-ventures`. Amounts are formatted as INR.

| KPI / page | Intended fact | What the code actually reads | Result on the live AR/Fin model |
|------------|---------------|------------------------------|----------------------------------|
| Open AR / Overdue AR (`useExecKPIs`) | Outstanding posted invoices | `ar_invoices.amountDue` | **[Verified]** `ArInvoice` has `total` and `priorCollected`, not `amountDue`. Filter `(amountDue ?? 0) > 0` drops every live invoice. KPI shows **0**, which looks complete. Outstanding is computed by ArService from collections and credits; reading `total` alone would still overstate open AR. |
| AR ageing (`useArAging`) | Open balance by age | `amountDue ?? totalAmount` | **[Verified]** Neither field exists on `ArInvoice`. Posted invoices fail the `> 0` filter, so ageing counts and amounts stay 0. |
| Rent collected | Posted receipts in group currency | sum of `ar_payments.amount` where status Posted | **[Verified]** Uses transaction amount. AR KPIs convert with `fx.rateToGroup`. Default AR group currency is USD; the dashboard then formats the sum as INR. EUR sample receipts are not comparable. |
| Net income / revenue trend | Fin P&L from posted journals | journal line `accountType === "Revenue" \| "Expense"` | **[Verified]** `JournalLine` has `accountCode`, debit, credit. Account type lives on the Fin chart of accounts. Revenue and expense stay **0**. `FinService.getPnL` already classifies by CoA type and is the operational P&L reader. |
| Occupancy | Occupied units | lease `unitId`, `endDate`, `unitNumber` | **[Verified]** `ArLease` uses `unit` and `end`. Occupancy denominator is empty, rate **0%**. |
| AP liability | Open vendor invoices | `outstandingAmount ?? totalAmount` on Approved / Partially Paid | **[Verified]** `VendorInvoice` has `amountDue` and `totalAmount`, not `outstandingAmount`. Status names match, so the KPI can be non-zero, but a partially paid invoice is summed at gross `totalAmount` rather than remaining `amountDue`. |
| Open work orders | Active work | status `Open` or `In Progress` | **[Verified]** `WorkOrderStatus` has no `Open`. Only `In Progress` can match. Draft and Approved work is excluded. |
| Pending POs | Draft / Approved POs | `ops_purchase_orders` | **[Verified]** Those status names exist on `PoStatus`. |
| Maintenance cost | Ops costs | `ops_costs` | Reads the ops store. No freshness or incomplete flag. |

**[Risk]** A zero KPI is currently indistinguishable from “no activity” and from “reader cannot see the source.” Design 02 requires **incomplete**, not zero.

**[Verified]** No analytics hook reads `bridge_entity_modes`. FND-05 stores the mode; EI does not consume it.

---

## 4. Double-count risk after FND-05

Today the executive net-income reader returns 0 because it looks for a field Fin lines do not have. That hides, rather than solves, the double-count.

| Mode | Operational facts | If a later reader adds both |
|------|-------------------|-----------------------------|
| Default `import-ledger` | AR invoices and receipts live in the AR book. Bridge will not post them to Fin. External GL, if any, lives in CDM. | Adding AR billed revenue to CDM rental income counts the same rent twice. Adding AR open items to Fin AR control (once bridged history exists) counts receivables twice. |
| `ops-ledger` | Human-approved bridge posts AR journals into Fin, stamped with canonical `entityId`. | Adding AR billed / collected revenue to Fin P&L revenue counts the same rent twice. Open AR may still be shown from ArService **or** from the Fin AR control account, not both. |

**[Verified]** Bridged Fin journals carry `entityId`. Fin P&L and Bud consolidation do not use that field.

**[Verified]** `computeConsolidation` attributes a Fin line to an entity only through `line.propertyId` and the static rental-os catalogue (`PROP-001`…`PROP-005` → `GNV-RE` / `GNV-PROP` / `GNV-INFRA`). The bridge copies the AR journal `propertyId` onto Fin lines and stamps canonical `entityId` on the journal header. The Meridian sample book uses `MER-1790`, `P001`, and `P002`, which are absent from that catalogue, so a bridged MHLP / BRL / CCL line is unattributed. An entity filter then drops it. A workspace-wide total still includes the amount; the per-entity split does not. MHLP must not be folded into GNV-RE by a property-name guess, and a future property id that happens to equal `PROP-001` must not inherit `GNV-RE` from the static catalogue.

**[Risk]** AP is Fin-owned. AR is ArService-owned until an entity is `ops-ledger`, and even then the AR subledger remains the collections SoR. EI must not treat Fin AP and AR as one “receivables” number.

Design 04 rule, restated for FND-06:

| Fact | import-ledger entity | ops-ledger entity |
|------|----------------------|-------------------|
| Open AR, ageing, collections | ArService only | ArService only |
| Rental revenue / NOI used as the entity P&L | CDM imported income statement for that entity, if published; otherwise incomplete. Do not add AR billed revenue on top. | Fin posted P&L for that canonical `entityId`, including bridged journals. Do not add AR billed revenue. |
| Cash from tenant receipts | ArService collections (operational) | Fin cash journals only if the KPI is a GL cash figure; label the source. Do not add both. |
| AP | FinService | FinService |
| Occupancy | ROS / AR leases | ROS / AR leases |
| Missing required source | Incomplete | Incomplete |

If an entity has **no** mode row, treat it as `import-ledger` (FND-05 default).

---

## 5. Other verified gaps

| ID | Finding | Impact |
|----|---------|--------|
| E-1 | Executive analytics bypass service-layer KPI functions and read raw records with the wrong field names. | Fake zeros on the live Meridian book. |
| E-2 | Alerts overdue-AR rule uses the same missing `amountDue` field. Vacant-unit rule reads lease `unitId`; `ArLease` has `unit`. Lease-expiry rules correctly read `lease.end`. | Live overdue AR does not raise `/rental-os/alerts`. Vacant-unit alerts cannot see sample units. |
| E-3 | CEO and estate pages still lead with demo KPIs. | Fake portfolio totals remain the first executive view. |
| E-4 | No executive KPI shows source, as-of, workspace, or entity mode. | Reader cannot tell AR, Fin, CDM, or demo apart. |
| E-5 | Analytics workspace is `DEFAULT_WORKSPACE`, not the session tenant. | Acceptable only while the demo tenant stays `meridian-ventures`. |
| E-6 | CDM `portfolioKpis` already implements incomplete + missing reason. | Pattern to reuse. Not yet applied to AR/Fin executive reads. |
| E-7 | Bud consolidation ignores Fin `entityId` and maps `propertyId` through the rental-os GNV catalogue. | Entity P&L after bridge omits Meridian sample properties. A colliding `PROP-*` id could attribute MHLP activity to GNV-RE. |
| E-8 | Currency: analytics formats INR; AR default group currency is USD. | A later EI number without a currency label is not auditable. |
| E-9 | CEO Agarwal KPI cards have no Design 02 “sample data” banner. | A reader can treat demo revenue and EBITDA as the live Meridian book beside the live AR panel. |

---

## 6. Options

### Option E1 — Mode-aware SoR readers (recommended)

**What:** One read layer for executive KPIs. Each KPI declares its owner, entity mode, currency, as-of, and completeness.  
**Rules:** import-ledger vs ops-ledger table in §4. Missing source → incomplete. Demo routes stay labelled sample and are excluded from any future agent tool.  
**In a later coding slice:** fix rental-os executive analytics and overdue-AR alerts to read ArService / Fin CoA / entity mode; stop showing fabricated zeros; put a source banner on `/` so demo group KPIs are not mistaken for the live AR panel.  
**Out of that slice unless separately scoped:** rewriting every Agarwal, estate, and Gnanova demo page into live books.

**Pros:** Matches Design 02 and 04; uses FND-05 mode rows; reuses the CDM incomplete pattern; does not change AR maths or posting.  
**Cons:** CEO dashboard remains partly demo until a later presentation slice. Must be explicit so users do not read sample EBITDA as live.

### Option E2 — Fin-only executive view

**What:** Executive money KPIs read Fin only.  
**Why not:** Default mode is import-ledger and the bridge is off. Fin P&L then omits AR rent. Open AR would disappear or be read from a Fin control account that was never posted.

### Option E3 — AR + CDM only, ignore Fin

**What:** Rent and receivables from ArService; statements from CDM.  
**Why not:** AP, bank, and ops-ledger entities live in Fin. Ignoring Fin hides payables and bridged books.

### Option E4 — Banner only

**What:** Leave formulas unchanged; add “sample” labels.  
**Why not:** Does not fix zero KPIs, does not consume entity mode, and does not meet the backlog test that `demoData` is not used as a live KPI source.

### Option E5 — Replace every demo page in FND-06

**What:** Rebuild CEO, estate, cash, and Gnanova pages from SoR services in one slice.  
**Why not as v1:** Large presentation rewrite, mixes demo portfolios (Agarwal / Dubai estate / Meridian) that are not the same legal-entity set. Higher chance of silent entity merges. Keep labelled demo pages out of agent tools; replace them only under a later authorisation.

---

## 7. Recommended FND-06 v1 boundary (if implementation is later authorised)

| In scope | Out of scope |
|----------|----------------|
| Executive analytics KPIs and the four rental-os analytics pages | AR invoice / receipt maths |
| Overdue AR alert rule field/source fix | Bridge posting, map, or default-on |
| Read `bridge_entity_modes`; missing row = import-ledger | Enabling the bridge |
| Completeness, source, currency, as-of, canonical entity | Cloud / document-bag EI |
| CEO page source separation: Agarwal KPIs carry a sample-data banner; live AR panel unchanged in maths | SEC apply |
| Bud / Fin entity attribution using journal `entityId` where an EI or consol read splits entities | MHLP → GNV-RE |
| Tests: empty CDM → incomplete; demoData not used for live executive KPIs; ops-ledger entity does not add AR revenue to Fin revenue; import-ledger entity does not add Fin AR journals that were never bridged | Car Rental OS |
| | Full rewrite of every demo route |

---

## 8. Decision table (assessment exit)

| Matter | Finding | Needs business approval | Needs technical approval | Impl authorised? |
|--------|---------|-------------------------|--------------------------|------------------|
| Live executive KPIs are SoR-correct | **No** — wrong fields, zeros shown as values | Aware | Yes | **No** |
| Entity mode consumed by EI | **No** | Confirm rule in §4 | Yes | **No** |
| Double-count possible once Fin P&L is read correctly | **Yes** | Confirm §4 | Yes | **No** |
| CDM KPIs already incomplete when empty | **Yes** | — | — | N/A |
| Demo pages still drive CEO totals | **Yes** | Choose label vs later rebuild | Yes | **No** |
| **Option E1 mode-aware readers** | **Recommended** | **Yes** | Yes | **No** until you say |
| Option E2 Fin-only | Not recommended | Yes | Yes | **No** |
| Option E3 AR+CDM only | Not recommended | Yes | Yes | **No** |
| Option E4 banner only | Insufficient | Yes | Yes | **No** |
| Option E5 rewrite all demo pages now | Too wide for v1 | Yes | Yes | **No** |
| FND-06 implementation | After E1 (or another option) | Yes | Yes | **No** |
| SEC / cloud | Separate HOLD | Security owner | DBA | **No** |

---

## 9. Recommended sequence

1. Accept or reject **Option E1** (or name another option).  
2. If E1 is accepted, authorise **FND-06 scope and acceptance criteria** before any KPI code, unless you explicitly authorise implementation in one step.  
3. Implementation, when authorised, must keep the bridge OFF by default and must not rewrite AR history.  
4. Full replacement of demo executive pages stays a later decision.  
5. SEC and cloud persistence stay separate.

Do not change KPI formulas from this assessment.

---

## 10. Immediate ask

Please choose one:

1. **Approve Option E1** as the FND-06 direction. Next gate would be scope and acceptance criteria, unless you separately authorise implementation.  
2. **Approve Option E2, E3, E4, or E5** instead (state which).  
3. **Request deeper analysis** of one surface (CEO dashboard, rental-os analytics, Bud consolidation, or CDM KPIs).

This document itself does **not** authorise code.

---

## Files inspected (non-exhaustive)

`docs/phase-0-5/02-financial-source-of-truth.md` · `04-ar-to-gl-integration.md` · `05-implementation-backlog.md` · `fnd-05-implementation-report.md` · `src/analytics/hooks.ts` · `src/analytics/ui/ExecutiveDashboard.tsx` · `src/ar/engine/types.ts` · `src/ar/engine/analytics.ts` · `src/ar/ui/embeds.tsx` · `src/ar/service/sample.ts` · `src/ar/service/arService.ts` · `src/fin/types.ts` · `src/fin/finService.ts` · `src/bridge/bridgeService.ts` · `src/alerts/alertEngine.ts` · `src/bud/consolidationEngine.ts` · `src/rental-os/data.ts` · `src/ops/types.ts` · `src/integrations/engine/metrics.ts` · `src/integrations/ui/connected.tsx` · `src/pages/DashboardPage.tsx` · `src/pages/ReceivablesPage.tsx` · `src/realestate/pages/ReDashboardPage.tsx` · `src/lib/demoData.ts` · `src/lib/commandData.ts` · `src/components/AppShell.tsx`
