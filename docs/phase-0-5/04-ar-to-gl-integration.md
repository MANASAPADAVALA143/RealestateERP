# Phase 0.5.4 — AR → GL Integration Design  
## Design only · 14 December 2026 (Asia/Calcutta)

> **FND-05 update:** Live-code assessment (CoA collision, missing Fin `entityId`, H1 IDB path, options G1–G4) lives in `fnd-05-ar-to-gl-assessment.md`. Scope and acceptance: `fnd-05-scope-and-acceptance.md`. This file remains the original design baseline.

**Context:** W2 / Sparks ADR defer AR→GL to a later wave. AR already builds **subledger journals** in `src/ar/engine/ledger.ts`. Fin owns **operational GL** via `FinService.createJournal` / `postJournal`. They are **not** automatically linked today.

---

## 1. Current state **[Verified]**

| Side | Behaviour |
|------|-----------|
| AR | `makeJournal` / invoice, payment, CN, deposit lines; trial balance helpers in AR engine |
| Fin | Separate CoA, periods, manual/AP-driven journals; posting rules + period close |
| Bridge | **None** for posting AR subledger into Fin GL |
| CDM | May contain imported external GL — analytical only |

---

## 2. Design goals

1. Keep AR as **subledger SoR** for tenant balances.  
2. Keep Fin as **operational GL SoR** for company books **when** EstateCFO is used as ops ledger.  
3. Provide an **optional, idempotent, human-approved** posting bridge.  
4. Never double-count revenue in EI (choose Fin posted + AR open **or** CDM imported GL — declare mode).  
5. No AI agent may post or approve bridge journals.

---

## 3. Proposed bridge architecture

```
ArService event (invoice posted / payment allocated / CN / deposit)
        ↓
Bridge candidate queue (workspace-scoped)
        ↓
Account map (AR AccountKey → Fin account id/code)
        ↓
Dry-run Fin journal preview (balanced)
        ↓
Human approve
        ↓
FinService.createJournal + postJournal
        ↓
Bridge audit: arJournalId ↔ finJournalId, hash of lines, status
```

### Idempotency key

`workspaceId + arJournalId` → at most one successful Fin journal.  
Re-run skips or returns existing link.

### Failure

Partial Fin create without post → leave Draft + bridge status `needs_repair`; do not invent balancing entries automatically beyond AR’s already-balanced lines.

---

## 4. Account mapping

Reuse AR `ArSettings.accounts` (`AccountKey` → code) as the **source of truth for AR intent**.  
Map each code to Fin CoA id within workspace:

| AR key | Typical Fin role |
|--------|------------------|
| receivables | Asset AR control |
| base_rent / cam / … | Revenue |
| deposits | Liability |
| unapplied | Liability |
| bad_debt / fx | Expense / other |

Unmapped key → candidate blocked (no post).

Entity: Fin journals must carry the **canonical** entity id (after alias resolution). Property/unit dims: store on Fin journal lines as soft refs if Fin schema allows; else description + analytics tags.

---

## 5. Period & FX

- Fin open period must contain AR journal date (or explicit period override with approval).  
- FX: AR journals already functionalise; bridge posts **functional** amounts into Fin; document group-currency reporting as analytics layer.  
- Closed Fin period → queue holds until reopen or adjusting period policy (business decision).

---

## 6. Interaction with imported CDM GL

| Mode | Use when |
|------|----------|
| **Ops-ledger mode** | Customer books live in Fin; bridge ON; CDM GL imports used for **external** entities only or disabled for same entity |
| **Import-ledger mode** | Customer GL lives in QuickBooks/Excel CDM; Fin used lightly; bridge **OFF** for those entities |

EI must set mode per legal entity. Mixing both for the same entity without reconciliation = **defect**.

---

## 7. Out of scope for first bridge slice

- Automatic payment runs / collections agents posting GL.  
- Reversal storms without AR reversal events.  
- Changing AR ledger maths.  
- Production migration.  
- Car Rental OS.

---

## 8. Acceptance criteria (future impl)

- [ ] Posting same AR journal twice creates one Fin journal.  
- [ ] Unmapped accounts refuse post.  
- [ ] Closed period refuses post with clear error.  
- [ ] Audit table/list shows ar↔fin link + timestamps + user.  
- [ ] EI documentation states ops vs import mode per entity.  
- [ ] No agent endpoint can call approve/post.
