# Phase 0.5.5 — Implementation Backlog & Acceptance  
## Design only · 14 December 2026 (Asia/Calcutta)

**Nothing below is authorised until a slice is explicitly approved.**

---

## 1. Backlog (suggested order)

| ID | Slice | Depends on | Risk reduced | Est. invasiveness |
|----|-------|------------|--------------|-------------------|
| **FND-01** | Fix Fin (and peer) sticky workspace singleton; pass Auth workspace into analytics/alerts | Design 01 | Workspace leak | Low–medium |
| **FND-02** | Auth workspace from membership (non-demo); empty-state UI; demo badge | Security invite path preferred | Hardcoded Meridian | Medium (AuthContext) |
| **FND-03** | Legal entity alias registry (data model + admin UI + unmapped report) | Design 03 | Entity drift | Medium |
| **FND-04** | Persistence strategy ADR (typed Fin/Bud vs IDB-only; ROS→`ros.*`) | Design 03 · FND-03d done | Fragmented SoR | Assessment: `fnd-04-persistence-adr-assessment.md` · impl **later** |
| **FND-05** | AR→GL bridge v1 (queue, map, dry-run, approve, idempotent post) | FND-01, FND-03/03d, FND-04 H1, Design 04 | Dual books | G1 locked · scope `fnd-05-scope-and-acceptance.md` · impl **later** |
| **FND-06** | EI read aggregators honour SoR map + freshness (no demoData) | FND-01, SoR doc, FND-05 modes | Fake KPIs | E1 locked · scope `fnd-06-scope-and-acceptance.md` · impl **later** |
| **SEC-01** | `supabase/phase0_5` scripts 05–07 rehearsal + credential rotation + production decision | Security report | Multi-tenant prod | **Separate programme** |

**Explicitly not in Phase 0.5 foundation:** QBO OAuth build-out (Sparks Phase 1), LLM agents (Phase 4), W2-P3 seed migration, CRO.

---

## 2. Gate model

```
Design package accepted
    → Approve FND-01 (singleton) 
    → Approve FND-02 (Auth) [may wait on SEC-01 staging]
    → Approve FND-03 (aliases)
    → Approve FND-04 (persistence ADR)
    → Approve FND-05 (AR→GL) only after 01+03
    → Approve FND-06 (EI reads) 
SEC-01 never blocked by agents; never blocks design acceptance
```

---

## 3. Global acceptance criteria (foundation “done enough” for Sparks Phase 1)

| # | Criterion |
|---|-----------|
| G1 | Workspace id consistent across ROS, Fin, Bud, AR hooks for a session |
| G2 | FinService cannot serve workspace A data after switch to B |
| G3 | Published SoR map used by any new EI work |
| G4 | Entity unmapped list available for demo workspace |
| G5 | AR→GL either **off with documented mode** or **idempotent bridge tested** |
| G6 | No production migrations applied without SEC + schema sign-off |
| G7 | No AI write tools shipped |
| G8 | Car Rental OS untouched |

---

## 4. Test expectations per slice (when coding authorised)

| Slice | Tests |
|-------|-------|
| FND-01 | Unit: two workspaces sequential getFinService isolation |
| FND-02 | Unit/integration: empty membership; membership select |
| FND-03 | Alias resolve / reject unknown |
| FND-05 | Idempotent post; unmapped block; closed period block |
| FND-06 | KPI incomplete when CDM empty; demoData not used |

---

## 5. Decision table (Phase 0.5 design exit)

| Matter | Design complete? | Needs business approval | Needs technical approval | Impl authorised? |
|--------|------------------|-------------------------|--------------------------|------------------|
| Org deferred | Yes | Confirm | — | N/A |
| Workspace remediation plan | Yes | Yes | Yes (Auth) | **No** |
| Financial SoR map | Yes | Yes | Yes | **No** |
| Persistence / entity aliases | Yes | Yes | Yes | **No** |
| AR→GL bridge design | Yes | Yes (ops vs import mode) | Yes | **No** |
| SEC-01 production | Prior report | Security owner | DBA | **No** (HOLD) |
| Sparks Phase 1 start | Blocked on foundation gates you choose | Yes | Yes | **No** until you say |

---

## 6. Immediate ask

1. Accept this Phase 0.5 **design package** as the foundation baseline.  
2. Choose the **first implementation slice** (recommend **FND-01**) under a new authorised ticket/PR.  
3. Keep SEC-01 and agent work on separate approvals.
