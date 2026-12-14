# Phase 0.5.1 — Organisation / Workspace Identity Remediation  
## Design only · 14 December 2026 (Asia/Calcutta)

**Evidence baseline:** Sparks Phase 0 audit · W2-P0 ADR · `AuthContext.tsx` · `serviceAdapter.ts` · `supabase/phase0_5/*`

---

## 1. Current state **[Verified]**

| Layer | Implementation |
|-------|----------------|
| Organisation | **Absent** (W2-P0 D3: no Org in Wave 2) |
| Workspace | `estatecfo.workspaces` in Postgres; app uses string id |
| Auth → workspace | `AuthContext` always returns `DEFAULT_WORKSPACE = "meridian-ventures"` |
| Membership | `estatecfo.user_workspaces` + RLS scripts; invite lifecycle **OUTSTANDING** on production HOLD |
| Demo mode | Sign-in disabled; same hardcoded workspace |
| ROS UI | Requires explicit non-empty `workspaceId` via `useAuth` + validation (W2-P2) |
| FinService | Sticky singleton binds **first** `workspaceId` passed |

---

## 2. Target model (design)

```
Organisation (optional future)
    └── Workspace  ← tenancy / RLS boundary (SoR: estatecfo.workspaces)
            └── Legal Entity (soft → later registry)
                    └── Property → Building → Unit (RosService)
            └── Fin / AR / Bud / Ops / CDM jobs (workspace-scoped)
```

**Near-term (Phase 0.5 implementation when authorised):**  
Do **not** require Organisation table. Fix **workspace identity propagation** and **membership-aware selection**. Defer Organisation to an explicit ADR reopen.

---

## 3. Remediation design

### R-WS-1 — Stop hardcoding as the only runtime source

| Step | Design |
|------|--------|
| 1 | Keep `meridian-ventures` as **demo default only** (W2-P0). |
| 2 | When Supabase session exists, resolve workspace from `user_workspaces` (prefer single membership; else last-selected stored preference). |
| 3 | UI must never silently fall back to Meridian if membership is empty — show “No workspace assigned”. |
| 4 | Demo mode may continue using Meridian **with a visible Demo Workspace badge**. |

**AuthContext change** is a **gated implementation item** (touches global auth). Not in this design PR.

### R-WS-2 — Fin (and peers) must not sticky-bind wrong workspace

| Service | Issue | Design fix |
|---------|-------|------------|
| `getFinService` | Singleton ignores later `workspaceId` | Key singleton by `workspaceId` or construct per call / per React tree |
| Bud / Ops / Alerts | Audit for same pattern | Same rule: workspace is constructor invariant |
| Analytics hooks | Hardcoded `DEFAULT_WORKSPACE` | Pass `useAuth().workspaceId` |

### R-WS-3 — Align with security Phase 0.5 (separate track)

| Security item | Relationship |
|---------------|--------------|
| Invite-only D2 | Required before multi-user production |
| Scripts 05–07 lifecycle | **Separate approval** — foundation design assumes invite-only once live |
| Production HOLD | Do not apply RLS scripts as part of Sparks/agent work |

### R-WS-4 — Organisation (deferred)

| Option | When |
|--------|------|
| Remain deferred | Until multi-workspace customers need cross-workspace rollups above workspace |
| Introduce `organisations` + `organisation_workspaces` | Separate ADR; executive consolidation can start as **multi-entity within one workspace** |

---

## 4. Acceptance criteria (for future implementation)

- [ ] Authenticated user with no membership cannot read/write Meridian data by default.  
- [ ] Switching workspace recreates Fin/Bud/Ops services for the new id (no sticky leak).  
- [ ] ROS / analytics / alerts receive the same workspace id as Auth.  
- [ ] Demo mode labelled; production path does not rely on hardcoded string alone.  
- [ ] No Car Rental OS changes.  
- [ ] Security script apply remains separately signed off.

---

## 5. Open decisions

| ID | Question | Recommendation |
|----|----------|----------------|
| D-WS-A | Multi-workspace UI switcher in first impl slice? | Yes, minimal dropdown if membership > 1 |
| D-WS-B | Introduce Organisation now? | **No** — defer |
| D-WS-C | Couple Auth fix with security 05–07 rehearsal? | Prefer security lifecycle first in staging; Auth can land in demo with guards |
