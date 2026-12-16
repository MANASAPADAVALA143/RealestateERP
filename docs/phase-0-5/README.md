# Phase 0.5 — Enterprise Foundation Readiness  
## Technical design package (read-only)

**Date:** 14 December 2026 (Asia/Calcutta)  
**Baseline:** Sparks Phase 0 merge `a6f5caf` · audit tip `1512d73`  
**Mode:** Design only · **Implementation not authorised**  
**Out of scope:** AI write tools · agent execution · production DB migrations · Car Rental OS · W2-P3 seed load

---

## Purpose

Make EstateCFO’s **data foundation reliable** before the Sparks agentic intelligence layer (Phases 1–4 of `docs/sparks-phased-execution-plan.md`).

This package answers: *who owns which money and property facts, under which tenant boundary, and how AR connects to GL without dual books.*

---

## Naming clarity

| Name | Meaning | Status |
|------|---------|--------|
| **Sparks Phase 0** | Repository audit + programme plan | **Merged** (`a6f5caf`) |
| **Phase 0.5 (this package)** | Enterprise foundation **design** | Design PR |
| **`supabase/phase0_5/`** | Security / RLS / invite lifecycle scripts | Production **HOLD** — remediation stays **separate** from agents and from this design’s future code unless separately approved |

---

## Documents in this package

| # | File | Topic |
|---|------|--------|
| 1 | `01-org-workspace-identity.md` | Organisation / workspace / Auth remediation design |
| 2 | `02-financial-source-of-truth.md` | Operational vs analytical SoR map |
| 3 | `03-persistence-entity-reconciliation.md` | IndexedDB / Postgres / document bag + entity ID drift |
| 4 | `04-ar-to-gl-integration.md` | AR subledger → Fin GL bridge design |
| 5 | `05-implementation-backlog.md` | Gated backlog + acceptance criteria |
| 6 | `fnd-01-implementation-report.md` | FND-01 delivered (`5fe3225`) |
| 7 | `fnd-03-entity-alias-implementation-spec.md` | FND-03 design spec (merged `dc95f71`) |
| 8 | `fnd-03a-implementation-report.md` | FND-03a service slice — types/store/tests |
| 9 | `fnd-03b-implementation-report.md` | FND-03b admin UI — aliases / unmapped / audit |
| 10 | `fnd-03d-implementation-report.md` | FND-03d Option A — Meridian Bud seed (merged) |
| 11 | `fnd-04-persistence-adr-assessment.md` | FND-04 persistence SoR assessment (docs only) |
| 12 | `fnd-05-ar-to-gl-assessment.md` | FND-05 AR→GL bridge assessment (docs only) |
| 13 | `fnd-05-scope-and-acceptance.md` | FND-05 G1 scope, failure handling, AC, release gates (docs only) |
| 14 | `fnd-05-implementation-report.md` | FND-05 G1 bridge implementation |
| 15 | `fnd-06-ei-read-assessment.md` | FND-06 EI read / SoR / entity-mode assessment (docs only) |
| 16 | `fnd-06-scope-and-acceptance.md` | FND-06 E1 scope, failure handling, AC, release gates (docs only) |

---

## Standing rules

1. No coding, schema apply, or seed execution from this PR.  
2. Do not conflate security HOLD remediation with foundation design approval.  
3. Accounting systems remain external sources; CDM is analytical; Fin/AR/Ops remain operational owners of their posts.  
4. Agents (future) are read-tool consumers only until a separate write-approval workflow exists.

---

## Recommended approval path

1. Review and accept this design package.  
2. Authorise **implementation slices** from `05-implementation-backlog.md` one gate at a time (e.g. Fin singleton fix before entity registry).  
3. Keep `supabase/phase0_5` production apply on its own security sign-off.  
4. Only then reopen Sparks Phase 1 (CDM/QBO) with a trustworthy tenancy and SoR baseline.
