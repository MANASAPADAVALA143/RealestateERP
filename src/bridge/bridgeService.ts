/**
 * FND-05 — Gated AR→GL bridge (G1).
 * Human approve only. IndexedDB/memory only. Never auto-posts. Never rewrites AR.
 */
import { defaultArSettings } from "../ar/service/arService.ts";
import type { ArSettings, Journal as ArJournal } from "../ar/engine/types.ts";
import { buildBudEntityGate } from "../bud/budEntityGate.ts";
import { getBudService } from "../bud/budService.ts";
import { FinService } from "../fin/finService.ts";
import type { JournalEntry, JournalLine as FinJournalLine, JournalType } from "../fin/types.ts";
import type { StorageAdapter } from "../integrations/service/storage.ts";
import type {
  BridgeAccountMap,
  BridgeActor,
  BridgeCandidate,
  BridgeDryRun,
  BridgeEntityMode,
  BridgeLink,
  BridgePreviewLine,
  BridgeSettings,
  LedgerMode,
} from "./types.ts";

export class BridgeError extends Error {}

function now(): string {
  return new Date().toISOString();
}

function uid(): string {
  return crypto.randomUUID().slice(0, 8);
}

function assertLocalAdapter(adapter: StorageAdapter, label: string): void {
  if (adapter.kind !== "indexeddb" && adapter.kind !== "memory") {
    throw new BridgeError(
      `FND-05 bridge refuses ${label} adapter kind "${adapter.kind}". IndexedDB (or memory in tests) only — document bag / cloud AR are out of v1.`,
    );
  }
}

function lineHash(lines: BridgePreviewLine[]): string {
  return lines
    .map((l) => `${l.finAccountCode}:${l.debit}:${l.credit}`)
    .sort()
    .join("|");
}

function journalTypeFor(sourceType: string): JournalType {
  if (sourceType === "payment" || sourceType === "allocation") return "AR Receipt";
  if (sourceType === "reversal") return "Reversal";
  return "AR Invoice";
}

export class BridgeService {
  constructor(
    private readonly arAdapter: StorageAdapter,
    private readonly finAdapter: StorageAdapter,
    private readonly workspaceId: string,
    private readonly options?: { beforePost?: () => Promise<void> },
  ) {}

  private ws = () => this.workspaceId;

  private fin(): FinService {
    return new FinService(this.finAdapter, this.ws());
  }

  assertLocalPersistence(): void {
    assertLocalAdapter(this.arAdapter, "AR");
    assertLocalAdapter(this.finAdapter, "Fin");
  }

  async settings(): Promise<BridgeSettings> {
    const id = `bridge:${this.ws()}`;
    const stored = await this.finAdapter.get<BridgeSettings>("bridge_settings", id);
    if (stored && stored.workspaceId === this.ws()) return stored;
    return { id, workspaceId: this.ws(), enabled: false, updatedAt: now() };
  }

  async setEnabled(enabled: boolean, by: string): Promise<BridgeSettings> {
    this.assertLocalPersistence();
    const row: BridgeSettings = {
      id: `bridge:${this.ws()}`,
      workspaceId: this.ws(),
      enabled,
      updatedAt: now(),
      updatedBy: by,
    };
    await this.finAdapter.put("bridge_settings", row);
    return row;
  }

  async listEntityModes(): Promise<BridgeEntityMode[]> {
    return this.finAdapter.getByIndex<BridgeEntityMode>("bridge_entity_modes", "workspaceId", this.ws());
  }

  /** Missing row ⇒ import-ledger (safe default). */
  async modeFor(canonicalEntityId: string): Promise<LedgerMode> {
    const id = `${this.ws()}:mode:${canonicalEntityId}`;
    const row = await this.finAdapter.get<BridgeEntityMode>("bridge_entity_modes", id);
    if (!row || row.workspaceId !== this.ws()) return "import-ledger";
    return row.mode;
  }

  async setEntityMode(canonicalEntityId: string, mode: LedgerMode, by: string): Promise<BridgeEntityMode> {
    this.assertLocalPersistence();
    const entity = await getBudService(this.finAdapter, this.ws()).getEntity(canonicalEntityId)
      ?? await getBudService(this.arAdapter, this.ws()).getEntity(canonicalEntityId);
    if (!entity || entity.workspaceId !== this.ws()) {
      throw new BridgeError(`Canonical entity "${canonicalEntityId}" not found in this workspace.`);
    }
    const row: BridgeEntityMode = {
      id: `${this.ws()}:mode:${canonicalEntityId}`,
      workspaceId: this.ws(),
      canonicalEntityId,
      mode,
      updatedAt: now(),
      updatedBy: by,
    };
    await this.finAdapter.put("bridge_entity_modes", row);
    return row;
  }

  async listMaps(): Promise<BridgeAccountMap[]> {
    return (await this.finAdapter.getByIndex<BridgeAccountMap>("bridge_account_maps", "workspaceId", this.ws()))
      .sort((a, b) => a.arKey.localeCompare(b.arKey));
  }

  async upsertMap(arKey: string, finAccountCode: string, by: string): Promise<BridgeAccountMap> {
    this.assertLocalPersistence();
    const key = arKey.trim();
    const code = finAccountCode.trim();
    if (!key) throw new BridgeError("AR map key is required.");
    if (!code) throw new BridgeError("Fin account code is required.");
    const row: BridgeAccountMap = {
      id: `${this.ws()}:map:${key}`,
      workspaceId: this.ws(),
      arKey: key,
      finAccountCode: code,
      approvedBy: by,
      approvedAt: now(),
      updatedAt: now(),
    };
    await this.finAdapter.put("bridge_account_maps", row);
    return row;
  }

  async listLinks(): Promise<BridgeLink[]> {
    return this.finAdapter.getByIndex<BridgeLink>("bridge_links", "workspaceId", this.ws());
  }

  /** AccountKey rows plus `bank:{code}` keys from current AR settings. */
  async mapKeys(): Promise<string[]> {
    const settings = await this.arSettings();
    const keys = Object.keys(settings.accounts);
    const banks = settings.bankAccounts.map((bank) => `bank:${bank.code}`);
    return [...keys, ...banks];
  }

  private async arSettings(): Promise<ArSettings> {
    const defaults = defaultArSettings(this.ws());
    const stored = await this.arAdapter.get<ArSettings>("ar_settings", defaults.id);
    if (!stored) return defaults;
    return {
      ...defaults,
      ...stored,
      accounts: { ...defaults.accounts, ...stored.accounts },
      bankAccounts: stored.bankAccounts?.length ? stored.bankAccounts : defaults.bankAccounts,
    };
  }

  private async arJournals(): Promise<ArJournal[]> {
    return this.arAdapter.getByIndex<ArJournal>("ar_journals", "workspaceId", this.ws());
  }

  private resolveArKey(settings: ArSettings, accountCode: string): string {
    const bank = settings.bankAccounts.find((b) => b.code === accountCode);
    if (bank) return `bank:${bank.code}`;
    const keys = (Object.keys(settings.accounts) as (keyof typeof settings.accounts)[])
      .filter((k) => settings.accounts[k]?.code === accountCode);
    if (keys.length === 1) return keys[0];
    if (keys.length > 1) {
      throw new BridgeError(`AR account code "${accountCode}" maps to multiple AccountKeys.`);
    }
    throw new BridgeError(`AR account code "${accountCode}" is not an AccountKey or bank code.`);
  }

  private async resolveCanonical(rawEntityId: string): Promise<string> {
    const gate = await buildBudEntityGate(this.arAdapter, this.ws());
    // Bud entities may live on the Fin/getAdapter path in the SPA.
    const gateFin = await buildBudEntityGate(this.finAdapter, this.ws());
    const primary = gate.resolve(rawEntityId);
    const secondary = gateFin.resolve(rawEntityId);
    const hit = primary.kind === "approved" ? primary : secondary;
    if (hit.kind === "unmapped") {
      throw new BridgeError(`Entity "${rawEntityId}" is unmapped in Bud.`);
    }
    if (hit.kind === "ambiguous") {
      throw new BridgeError(`Entity "${rawEntityId}" is ambiguous in Bud aliases.`);
    }
    return hit.canonicalEntityId;
  }

  private async buildPreview(journal: ArJournal): Promise<BridgeDryRun> {
    const settings = await this.arSettings();
    const maps = new Map((await this.listMaps()).map((m) => [m.arKey, m]));
    const fin = this.fin();
    const accounts = await fin.listAccounts();
    const byCode = new Map(accounts.map((a) => [a.code, a]));

    const canonicalEntityId = await this.resolveCanonical(journal.entityId);
    const lines: BridgePreviewLine[] = [];

    for (const line of journal.lines) {
      const arKey = this.resolveArKey(settings, line.account);
      const map = maps.get(arKey);
      if (!map) throw new BridgeError(`No approved Fin map for AR key "${arKey}".`);
      const finAcc = byCode.get(map.finAccountCode);
      if (!finAcc) throw new BridgeError(`Mapped Fin account "${map.finAccountCode}" does not exist.`);
      if (!finAcc.isActive) throw new BridgeError(`Mapped Fin account "${map.finAccountCode}" is inactive.`);
      if (finAcc.isControl) throw new BridgeError(`Mapped Fin account "${map.finAccountCode}" is a control account.`);
      lines.push({
        arKey,
        arAccountCode: line.account,
        finAccountCode: finAcc.code,
        finAccountName: finAcc.name,
        debit: line.debit,
        credit: line.credit,
        propertyId: journal.propertyId || undefined,
        description: `${journal.description} · ${line.accountName}`,
      });
    }

    const totalDebit = Math.round(lines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
    const totalCredit = Math.round(lines.reduce((s, l) => s + l.credit, 0) * 100) / 100;
    return {
      arJournalId: journal.id,
      arJournalNumber: journal.number,
      date: journal.date,
      canonicalEntityId,
      balanced: totalDebit === totalCredit && lines.length >= 2,
      totalDebit,
      totalCredit,
      lines,
    };
  }

  private async blockReasonFor(journal: ArJournal): Promise<string | undefined> {
    const settings = await this.settings();
    if (!settings.enabled) return "Bridge is off.";
    try {
      this.assertLocalPersistence();
      const canonical = await this.resolveCanonical(journal.entityId);
      const mode = await this.modeFor(canonical);
      if (mode !== "ops-ledger") return `Entity ${canonical} is import-ledger (bridge off for this entity).`;
      const preview = await this.buildPreview(journal);
      if (!preview.balanced) return "Dry-run is not balanced.";
      const period = await this.periodCovering(journal.date);
      if (!period) return `No Fin period covers ${journal.date}.`;
      if (period.status !== "Open") return `Fin period ${period.name} is ${period.status}.`;
      return undefined;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  private async periodCovering(date: string) {
    const periods = await this.fin().listPeriods();
    return periods.find((p) => date >= p.startDate && date <= p.endDate);
  }

  async listCandidates(): Promise<BridgeCandidate[]> {
    const journals = await this.arJournals();
    const links = new Map((await this.listLinks()).map((l) => [l.arJournalId, l]));
    const out: BridgeCandidate[] = [];
    for (const j of journals.sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number))) {
      const link = links.get(j.id);
      if (link?.status === "posted") continue;
      out.push({
        arJournalId: j.id,
        arJournalNumber: j.number,
        date: j.date,
        entityId: j.entityId,
        description: j.description,
        sourceType: j.sourceType,
        linkStatus: link?.status,
        finJournalId: link?.finJournalId,
        blockReason: await this.blockReasonFor(j),
      });
    }
    return out;
  }

  async dryRun(arJournalId: string): Promise<BridgeDryRun> {
    const journal = await this.arAdapter.get<ArJournal>("ar_journals", arJournalId);
    if (!journal || journal.workspaceId !== this.ws()) {
      throw new BridgeError(`AR journal "${arJournalId}" not found in workspace.`);
    }
    try {
      const preview = await this.buildPreview(journal);
      const settings = await this.settings();
      let blockReason: string | undefined;
      if (!settings.enabled) blockReason = "Bridge is off.";
      else {
        const mode = await this.modeFor(preview.canonicalEntityId);
        if (mode !== "ops-ledger") blockReason = `Entity ${preview.canonicalEntityId} is import-ledger.`;
      }
      return { ...preview, blockReason };
    } catch (e) {
      return {
        arJournalId: journal.id,
        arJournalNumber: journal.number,
        date: journal.date,
        canonicalEntityId: "",
        balanced: false,
        totalDebit: 0,
        totalCredit: 0,
        lines: [],
        blockReason: e instanceof Error ? e.message : String(e),
      };
    }
  }

  /**
   * Human approve + period-safe Fin post.
   * Idempotent on workspaceId + arJournalId.
   */
  async approveAndPost(arJournalId: string, actor: BridgeActor): Promise<BridgeLink> {
    if (actor.kind !== "human") {
      throw new BridgeError("Bridge approve/post is human-only. Agents cannot post.");
    }
    if (!actor.name?.trim()) throw new BridgeError("Approver name is required.");

    this.assertLocalPersistence();
    const settings = await this.settings();
    if (!settings.enabled) throw new BridgeError("Bridge is off.");

    const existing = await this.finAdapter.get<BridgeLink>("bridge_links", `${this.ws()}:link:${arJournalId}`);
    if (existing?.status === "posted" && existing.finJournalId) {
      return existing;
    }

    const journal = await this.arAdapter.get<ArJournal>("ar_journals", arJournalId);
    if (!journal || journal.workspaceId !== this.ws()) {
      throw new BridgeError(`AR journal "${arJournalId}" not found in workspace.`);
    }

    // Snapshot AR row — must remain unchanged.
    const arBefore = structuredClone(journal);

    const canonical = await this.resolveCanonical(journal.entityId);
    const mode = await this.modeFor(canonical);
    if (mode !== "ops-ledger") {
      throw new BridgeError(`Entity ${canonical} is import-ledger; bridge post refused.`);
    }

    const period = await this.periodCovering(journal.date);
    if (!period) throw new BridgeError(`No Fin period covers ${journal.date}.`);
    if (period.status !== "Open") {
      throw new BridgeError(`Fin period ${period.name} is ${period.status}.`);
    }

    const fin = this.fin();

    // Repair path: draft already created.
    if (existing?.status === "needs_repair" && existing.finJournalId) {
      if (this.options?.beforePost) await this.options.beforePost();
      await fin.postJournalIfPeriodOpen(existing.finJournalId, actor.name.trim());
      const repaired: BridgeLink = {
        ...existing,
        status: "posted",
        postedAt: now(),
        updatedAt: now(),
        approvedBy: actor.name.trim(),
        approvedAt: now(),
      };
      await this.finAdapter.put("bridge_links", repaired);
      await this.assertArUnchanged(arBefore);
      return repaired;
    }

    let finJournal: JournalEntry;

    if (journal.sourceType === "reversal" && journal.reverses) {
      const originalLink = await this.finAdapter.get<BridgeLink>(
        "bridge_links",
        `${this.ws()}:link:${journal.reverses}`,
      );
      if (originalLink?.status === "posted" && originalLink.finJournalId) {
        const reversalDraft = await fin.reverseJournal(originalLink.finJournalId, journal.date, actor.name.trim());
        // Stamp entity on the reversal draft.
        const stamped: JournalEntry = {
          ...reversalDraft,
          entityId: canonical,
          reference: journal.number,
          narration: `AR bridge reversal ${journal.number}: ${journal.description}`,
        };
        await this.finAdapter.put("fin_journals", stamped);
        finJournal = stamped;
      } else {
        finJournal = await this.createMappedDraft(journal, canonical, period.id, actor.name.trim());
      }
    } else {
      finJournal = await this.createMappedDraft(journal, canonical, period.id, actor.name.trim());
    }

    const preview = journal.sourceType === "reversal" && journal.reverses
      ? await this.safePreviewOrFromFin(journal, finJournal)
      : await this.buildPreview(journal);

    const linkBase: BridgeLink = {
      id: `${this.ws()}:link:${arJournalId}`,
      workspaceId: this.ws(),
      arJournalId,
      finJournalId: finJournal.id,
      status: "needs_repair",
      lineHash: lineHash(preview.lines.length ? preview.lines : finJournal.lines.map((l) => ({
        arKey: "",
        arAccountCode: "",
        finAccountCode: l.accountCode,
        finAccountName: l.accountName,
        debit: l.debit,
        credit: l.credit,
        description: l.description,
      }))),
      canonicalEntityId: canonical,
      approvedBy: actor.name.trim(),
      approvedAt: now(),
      reversesArJournalId: journal.reverses,
      createdAt: existing?.createdAt ?? now(),
      updatedAt: now(),
    };
    await this.finAdapter.put("bridge_links", linkBase);

    try {
      if (this.options?.beforePost) await this.options.beforePost();
      await fin.postJournalIfPeriodOpen(finJournal.id, actor.name.trim());
    } catch (e) {
      await this.assertArUnchanged(arBefore);
      throw e instanceof Error ? e : new BridgeError(String(e));
    }

    const posted: BridgeLink = {
      ...linkBase,
      status: "posted",
      postedAt: now(),
      updatedAt: now(),
    };
    await this.finAdapter.put("bridge_links", posted);
    await this.assertArUnchanged(arBefore);
    return posted;
  }

  private async safePreviewOrFromFin(journal: ArJournal, finJournal: JournalEntry): Promise<BridgeDryRun> {
    try {
      return await this.buildPreview(journal);
    } catch {
      return {
        arJournalId: journal.id,
        arJournalNumber: journal.number,
        date: journal.date,
        canonicalEntityId: finJournal.entityId ?? "",
        balanced: true,
        totalDebit: finJournal.totalDebit,
        totalCredit: finJournal.totalCredit,
        lines: finJournal.lines.map((l) => ({
          arKey: "",
          arAccountCode: "",
          finAccountCode: l.accountCode,
          finAccountName: l.accountName,
          debit: l.debit,
          credit: l.credit,
          description: l.description,
        })),
      };
    }
  }

  private async createMappedDraft(
    journal: ArJournal,
    canonical: string,
    periodId: string,
    _by: string,
  ): Promise<JournalEntry> {
    const preview = await this.buildPreview(journal);
    if (!preview.balanced) throw new BridgeError("Dry-run is not balanced.");
    const lines: FinJournalLine[] = preview.lines.map((l) => ({
      id: uid(),
      accountCode: l.finAccountCode,
      accountName: l.finAccountName,
      description: l.description,
      debit: l.debit,
      credit: l.credit,
      propertyId: l.propertyId,
    }));
    return this.fin().createJournal({
      date: journal.date,
      periodId,
      type: journalTypeFor(journal.sourceType),
      reference: journal.number,
      narration: `AR bridge ${journal.number}: ${journal.description}`,
      lines,
      status: "Draft",
      entityId: canonical,
    });
  }

  private async assertArUnchanged(before: ArJournal): Promise<void> {
    const after = await this.arAdapter.get<ArJournal>("ar_journals", before.id);
    if (!after) throw new BridgeError("AR journal disappeared during bridge post.");
    if (after.entityId !== before.entityId) {
      throw new BridgeError("Bridge must not rewrite AR entityId.");
    }
    if (JSON.stringify(after.lines) !== JSON.stringify(before.lines)) {
      throw new BridgeError("Bridge must not rewrite AR journal lines.");
    }
  }
}
