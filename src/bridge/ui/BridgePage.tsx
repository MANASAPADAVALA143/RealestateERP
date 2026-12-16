import { useCallback, useEffect, useState } from "react";
import { ArPage } from "@/ar/ui/kit";
import { Button, Notice, Section, inputClass } from "@/integrations/ui/components";
import { integrationService, useAsync } from "@/integrations/ui/hooks";
import { getBudService } from "@/bud/budService";
import { getFinService } from "@/fin/finService";
import { getAdapter } from "@/lib/serviceAdapter";
import type { LegalEntity } from "@/bud/types";
import { bridgeService } from "../hooks.ts";
import type { BridgeAccountMap, BridgeCandidate, BridgeDryRun, BridgeSettings, LedgerMode } from "../types.ts";

export function ArGlBridgePage() {
  const workspace = useAsync(async () => {
    const app = await integrationService.app();
    return { tenantId: app.currentTenant };
  });
  const ws = workspace.data?.tenantId;
  const [settings, setSettings] = useState<BridgeSettings | null>(null);
  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [modes, setModes] = useState<Record<string, LedgerMode>>({});
  const [maps, setMaps] = useState<BridgeAccountMap[]>([]);
  const [mapKeys, setMapKeys] = useState<string[]>([]);
  const [draftMap, setDraftMap] = useState<Record<string, string>>({});
  const [candidates, setCandidates] = useState<BridgeCandidate[]>([]);
  const [preview, setPreview] = useState<BridgeDryRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!ws) return;
    const adapter = getAdapter();
    await getBudService(adapter, ws).seedDefaultEntities();
    await getFinService(adapter, ws).seedDefaultCoa();
    await getFinService(adapter, ws).seedFy2627Periods();
    const svc = bridgeService(ws);
    const [s, ents, modeRows, mapRows, queue, keys] = await Promise.all([
      svc.settings(),
      getBudService(adapter, ws).listEntities(),
      svc.listEntityModes(),
      svc.listMaps(),
      svc.listCandidates(),
      svc.mapKeys(),
    ]);
    setSettings(s);
    setEntities(ents);
    const modeMap: Record<string, LedgerMode> = {};
    for (const e of ents) modeMap[e.id] = "import-ledger";
    for (const row of modeRows) modeMap[row.canonicalEntityId] = row.mode;
    setModes(modeMap);
    setMaps(mapRows);
    setMapKeys(keys);
    const draft: Record<string, string> = {};
    for (const key of keys) draft[key] = mapRows.find((m) => m.arKey === key)?.finAccountCode ?? "";
    setDraftMap(draft);
    setCandidates(queue);
  }, [ws]);

  useEffect(() => {
    reload().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [reload]);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await fn();
      await reload();
      setMessage(ok);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (workspace.error) {
    return (
      <ArPage title="AR → GL Bridge">
        <Notice tone="amber">{workspace.error}</Notice>
      </ArPage>
    );
  }
  if (!ws) return <ArPage title="AR → GL Bridge"><p className="text-sm text-navy/60">Loading workspace…</p></ArPage>;

  return (
    <ArPage
      title="AR → GL Bridge"
      subtitle="Optional, human-approved posting from AR subledger journals into Fin. Bridge defaults off. IndexedDB only."
    >
      {error ? <Notice tone="amber">{error}</Notice> : null}
      {message ? <Notice tone="green">{message}</Notice> : null}

      <Section title="Bridge control">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!settings?.enabled}
            disabled={busy}
            onChange={(event) => run(async () => {
              await bridgeService(ws).setEnabled(event.target.checked, "CFO Office");
            }, event.target.checked ? "Bridge enabled." : "Bridge disabled.")}
          />
          Enable AR → GL bridge for this workspace
        </label>
        <p className="mt-2 text-xs text-navy/55">
          Default is off. Enabling does not post anything. Each legal entity stays import-ledger until you switch it to ops-ledger.
          Cloud / document-bag adapters are refused. Agents cannot approve or post.
        </p>
      </Section>

      <Section title="Entity ledger mode">
        <table className="data-table text-sm">
          <thead><tr><th>Entity</th><th>Mode</th></tr></thead>
          <tbody>
            {entities.map((entity) => (
              <tr key={entity.id}>
                <td>{entity.code} · {entity.name}</td>
                <td>
                  <select
                    aria-label={`Ledger mode ${entity.code}`}
                    className={inputClass}
                    value={modes[entity.id] ?? "import-ledger"}
                    disabled={busy}
                    onChange={(event) => run(async () => {
                      await bridgeService(ws).setEntityMode(entity.id, event.target.value as LedgerMode, "CFO Office");
                    }, `${entity.code} set to ${event.target.value}.`)}
                  >
                    <option value="import-ledger">import-ledger (bridge off)</option>
                    <option value="ops-ledger">ops-ledger (bridge eligible)</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Account map (AR key → Fin code)">
        <p className="mb-2 text-xs text-navy/55">
          Map explicitly. Do not assume AR codes equal Fin codes (AR 1200 is receivables; Fin 1200 is prepaid).
          Add missing Fin accounts in Chart of Accounts first. Control accounts are refused.
        </p>
        <table className="data-table text-sm">
          <thead><tr><th>AR key</th><th>Fin account code</th><th /></tr></thead>
          <tbody>
            {mapKeys.map((key) => (
              <tr key={key}>
                <td>{key}</td>
                <td>
                  <input
                    aria-label={`Fin code for ${key}`}
                    className={`${inputClass} w-28`}
                    value={draftMap[key] ?? ""}
                    onChange={(event) => setDraftMap({ ...draftMap, [key]: event.target.value })}
                  />
                </td>
                <td>
                  <Button
                    disabled={busy || !(draftMap[key] ?? "").trim()}
                    onClick={() => run(async () => {
                      await bridgeService(ws).upsertMap(key, draftMap[key], "CFO Office");
                    }, `Mapped ${key} → ${draftMap[key]}.`)}
                  >
                    Save map
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {maps.length ? <p className="mt-2 text-xs text-navy/50">{maps.length} approved map row(s).</p> : null}
      </Section>

      <Section title="Candidate queue">
        <table className="data-table text-sm">
          <thead><tr><th>AR journal</th><th>Date</th><th>Entity</th><th>Status</th><th /></tr></thead>
          <tbody>
            {candidates.map((row) => (
              <tr key={row.arJournalId}>
                <td>{row.arJournalNumber}<div className="text-xs text-navy/50">{row.description}</div></td>
                <td>{row.date}</td>
                <td>{row.entityId}</td>
                <td className="text-xs">{row.blockReason ?? (row.linkStatus === "needs_repair" ? "needs repair" : "ready")}</td>
                <td className="space-x-1">
                  <Button disabled={busy} onClick={() => run(async () => {
                    setPreview(await bridgeService(ws).dryRun(row.arJournalId));
                  }, "Dry-run ready.")}>Dry-run</Button>
                  <Button disabled={busy || !!row.blockReason} onClick={() => run(async () => {
                    await bridgeService(ws).approveAndPost(row.arJournalId, { kind: "human", name: "CFO Office" });
                    setPreview(null);
                  }, `Posted ${row.arJournalNumber}.`)}>Approve & post</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {candidates.length === 0 ? <p className="text-sm text-navy/55">No unbridged AR journals.</p> : null}
      </Section>

      {preview ? (
        <Section title={`Dry-run ${preview.arJournalNumber}`}>
          {preview.blockReason ? <Notice tone="amber">{preview.blockReason}</Notice> : null}
          <p className="text-sm">Entity {preview.canonicalEntityId || "—"} · Debit {preview.totalDebit} · Credit {preview.totalCredit} · {preview.balanced ? "Balanced" : "Not balanced"}</p>
          <table className="data-table mt-2 text-sm">
            <thead><tr><th>AR</th><th>Fin</th><th>Debit</th><th>Credit</th></tr></thead>
            <tbody>
              {preview.lines.map((line, i) => (
                <tr key={i}>
                  <td>{line.arKey} ({line.arAccountCode})</td>
                  <td>{line.finAccountCode} {line.finAccountName}</td>
                  <td>{line.debit}</td>
                  <td>{line.credit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      ) : null}
    </ArPage>
  );
}
