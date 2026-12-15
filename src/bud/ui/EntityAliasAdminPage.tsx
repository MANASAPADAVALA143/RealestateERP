/**
 * FND-03b/c3 — Legal Entity Alias Administration UI.
 * Propose / approve / reject aliases, unmapped queue (AR/CDM/ROS), audit trail.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useEntities, entityAliasService, useWorkspaceIdForBud } from "../hooks.ts";
import {
  collectUnmappedScanSources,
  rosSoftRefWarnings,
  type RosSoftRefWarning,
} from "../unmappedEntityScan.ts";
import { getAdapter } from "../../lib/serviceAdapter.ts";
import type {
  EntityAlias,
  EntityAliasSourceSystem,
  EntityAliasStatus,
  UnmappedRow,
} from "../entityAliasTypes.ts";

type Tab = "aliases" | "propose" | "unmapped" | "audit";

const SOURCES: EntityAliasSourceSystem[] = [
  "ar", "cdm", "ros", "excel", "yardi", "qbo", "bud", "other",
];

const inp =
  "w-full rounded-xl border border-navy/15 bg-[#F8F6F0] px-3 py-2 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-[#C79A2B]/30";
const lbl = "block text-xs font-semibold uppercase tracking-widest text-navy/50 mb-1";

function statusTone(status: EntityAliasStatus) {
  if (status === "approved") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "rejected") return "bg-red-50 text-red-700 border-red-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

function TabButton({
  id,
  active,
  onClick,
  children,
}: {
  id: Tab;
  active: Tab;
  onClick: (id: Tab) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(id)}
      className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
        active === id
          ? "bg-[#0A1628] text-white"
          : "border border-navy/10 bg-white text-navy/70 hover:border-navy/25"
      }`}
    >
      {children}
    </button>
  );
}

export function EntityAliasAdminPage() {
  const workspaceId = useWorkspaceIdForBud();
  const { data: entities, loading: entitiesLoading, refresh: refreshEntities } = useEntities();
  const [tab, setTab] = useState<Tab>("aliases");
  const [statusFilter, setStatusFilter] = useState<EntityAliasStatus | "All">("All");
  const [aliases, setAliases] = useState<EntityAlias[]>([]);
  const [unmapped, setUnmapped] = useState<UnmappedRow[]>([]);
  const [rosWarnings, setRosWarnings] = useState<RosSoftRefWarning[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [propose, setPropose] = useState({
    canonicalEntityId: "",
    alias: "",
    sourceSystem: "ar" as EntityAliasSourceSystem,
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const loadAliases = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await entityAliasService().listAliases(
        statusFilter === "All" ? undefined : { status: statusFilter },
      );
      setAliases(rows);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  const scanUnmapped = useCallback(async () => {
    setScanning(true);
    setError("");
    try {
      const adapter = getAdapter();
      const sources = await collectUnmappedScanSources(adapter, workspaceId);
      const [rows, warnings] = await Promise.all([
        entityAliasService().listUnmapped(sources),
        rosSoftRefWarnings(adapter, workspaceId),
      ]);
      setUnmapped(rows);
      setRosWarnings(warnings);
    } catch (err) {
      setError(String(err));
    } finally {
      setScanning(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadAliases();
  }, [loadAliases]);

  useEffect(() => {
    if (tab === "unmapped") void scanUnmapped();
  }, [tab, scanUnmapped]);

  const entityName = useMemo(() => {
    const map = new Map((entities ?? []).map((e) => [e.id, e.name]));
    return (id: string) => map.get(id) ?? id;
  }, [entities]);

  const auditRows = useMemo(
    () =>
      [...aliases]
        .filter((row) => row.status === "approved" || row.status === "rejected")
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")),
    [aliases],
  );

  const duplicateWarnings = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of aliases.filter((r) => r.status !== "rejected")) {
      counts.set(row.aliasNormalized, (counts.get(row.aliasNormalized) ?? 0) + 1);
    }
    return [...counts.entries()].filter(([, n]) => n > 1).map(([alias]) => alias);
  }, [aliases]);

  async function handlePropose(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await entityAliasService().proposeAlias({
        canonicalEntityId: propose.canonicalEntityId,
        alias: propose.alias,
        sourceSystem: propose.sourceSystem,
        proposedBy: "current-user",
        notes: propose.notes || undefined,
      });
      setNotice(`Alias "${propose.alias}" proposed for review.`);
      setPropose({ canonicalEntityId: "", alias: "", sourceSystem: "ar", notes: "" });
      setTab("aliases");
      await loadAliases();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function approve(id: string) {
    setBusyId(id);
    setError("");
    try {
      await entityAliasService().approveAlias(id, "current-user");
      setNotice("Alias approved.");
      await loadAliases();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string) {
    const reason = window.prompt("Rejection reason (optional)") ?? undefined;
    setBusyId(id);
    setError("");
    try {
      await entityAliasService().rejectAlias(id, "current-user", reason || undefined);
      setNotice("Alias rejected.");
      await loadAliases();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusyId(null);
    }
  }

  function prefillFromUnmapped(row: UnmappedRow) {
    setPropose({
      canonicalEntityId: propose.canonicalEntityId || (entities?.[0]?.id ?? ""),
      alias: row.alias,
      sourceSystem: row.sourceSystem,
      notes: `Proposed from unmapped ${row.sourceSystem} identifier.`,
    });
    setTab("propose");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C79A2B]">
            FND-03b · Workspace {workspaceId}
          </p>
          <h1 className="mt-1 font-serif text-2xl text-[#0A1628]">Entity aliases</h1>
          <p className="mt-1 max-w-2xl text-sm text-navy/60">
            Map external codes (AR, CDM, imports) to Bud legal entities. MHLP and GNV-* stay separate
            unless a human explicitly approves a link. No silent remaps.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/rental-os/entities"
            className="rounded-xl border border-navy/15 px-4 py-2 text-sm font-semibold text-navy/70 hover:border-navy/30"
          >
            Canonical registry
          </Link>
          <button
            type="button"
            onClick={() => {
              void refreshEntities();
              void loadAliases();
              if (tab === "unmapped") void scanUnmapped();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-navy/15 px-4 py-2 text-sm font-semibold text-navy/70 hover:border-navy/30"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <TabButton id="aliases" active={tab} onClick={setTab}>
          Alias list
        </TabButton>
        <TabButton id="propose" active={tab} onClick={setTab}>
          Propose
        </TabButton>
        <TabButton id="unmapped" active={tab} onClick={setTab}>
          Unmapped queue
        </TabButton>
        <TabButton id="audit" active={tab} onClick={setTab}>
          Audit history
        </TabButton>
      </div>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      {duplicateWarnings.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Duplicate / conflict warning</p>
            <p className="mt-1 text-amber-800/90">
              Multiple non-rejected rows share normalized alias: {duplicateWarnings.join(", ")}.
              Approve/reject until one active mapping remains.
            </p>
          </div>
        </div>
      )}

      {tab === "aliases" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold uppercase tracking-widest text-navy/50">Status</label>
            <select
              className={`${inp} w-auto`}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as EntityAliasStatus | "All")}
            >
              {["All", "proposed", "approved", "rejected"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#C79A2B] border-t-transparent" />
            </div>
          ) : aliases.length === 0 ? (
            <div className="rounded-2xl border border-navy/10 bg-white py-14 text-center">
              <Link2 className="mx-auto h-10 w-10 text-navy/20" />
              <p className="mt-3 text-sm font-semibold text-navy">No aliases yet</p>
              <p className="mt-1 text-sm text-navy/50">Propose a mapping from an external code to a Bud entity.</p>
              <button
                type="button"
                onClick={() => setTab("propose")}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#C79A2B] px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Propose alias
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-navy/10 bg-[#F8F6F0] text-[11px] uppercase tracking-widest text-navy/50">
                  <tr>
                    <th className="px-4 py-3">Alias</th>
                    <th className="px-4 py-3">Canonical</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {aliases.map((row) => (
                    <tr key={row.id} className="border-b border-navy/5 last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy">{row.alias}</p>
                        <p className="text-xs text-navy/40">{row.aliasNormalized}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-navy">{row.canonicalEntityId}</p>
                        <p className="text-xs text-navy/50">{entityName(row.canonicalEntityId)}</p>
                      </td>
                      <td className="px-4 py-3 text-navy/70">{row.sourceSystem}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${statusTone(row.status)}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {row.status === "proposed" ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyId === row.id}
                              onClick={() => void approve(row.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === row.id}
                              onClick={() => void reject(row.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-navy/40">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "propose" && (
        <form onSubmit={handlePropose} className="max-w-xl space-y-4 rounded-2xl border border-navy/10 bg-white p-6 shadow-sm">
          <div className="flex gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] px-3 py-3 text-xs text-navy/70">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#C79A2B]" />
            Approving MHLP → GNV-RE (or any cross-portfolio link) requires verified legal evidence. Defaults never create that mapping.
          </div>
          <div>
            <label className={lbl}>Canonical Bud entity *</label>
            <select
              className={inp}
              required
              disabled={entitiesLoading}
              value={propose.canonicalEntityId}
              onChange={(e) => setPropose((s) => ({ ...s, canonicalEntityId: e.target.value }))}
            >
              <option value="">Select entity…</option>
              {(entities ?? []).map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.code} — {entity.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={lbl}>External alias *</label>
            <input
              className={inp}
              required
              value={propose.alias}
              onChange={(e) => setPropose((s) => ({ ...s, alias: e.target.value }))}
              placeholder="e.g. MHLP, BRL, external code"
            />
          </div>
          <div>
            <label className={lbl}>Source system *</label>
            <select
              className={inp}
              value={propose.sourceSystem}
              onChange={(e) =>
                setPropose((s) => ({ ...s, sourceSystem: e.target.value as EntityAliasSourceSystem }))
              }
            >
              {SOURCES.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={lbl}>Notes</label>
            <textarea
              className={inp}
              rows={2}
              value={propose.notes}
              onChange={(e) => setPropose((s) => ({ ...s, notes: e.target.value }))}
              placeholder="Business rationale / evidence reference"
            />
          </div>
          <button
            type="submit"
            disabled={saving || !(entities?.length)}
            className="rounded-xl bg-[#C79A2B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#b8891e] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Submit proposal"}
          </button>
        </form>
      )}

      {tab === "unmapped" && (
        <div className="space-y-4">
          <p className="text-sm text-navy/60">
            Read-only scan of AR invoice entityIds, CDM base catalog, and Rental OS demo soft-refs (FND-03c3).
            Does not alter source data. No RosService persistence store on this build — ROS scan uses demo catalogs only.
          </p>
          {scanning ? (
            <div className="flex justify-center py-16">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#C79A2B] border-t-transparent" />
            </div>
          ) : (
            <>
          {rosWarnings.length > 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold">{rosWarnings.length} ROS soft-ref warning(s)</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {rosWarnings.slice(0, 12).map((warning) => (
                  <li key={`${warning.source}-${warning.recordId}`}>{warning.message}</li>
                ))}
                {rosWarnings.length > 12 ? <li>…and {rosWarnings.length - 12} more</li> : null}
              </ul>
            </div>
          ) : null}
          {unmapped.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center text-sm text-emerald-800">
              No unmapped external entity codes in the current scan.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-navy/10 bg-[#F8F6F0] text-[11px] uppercase tracking-widest text-navy/50">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Hits</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {unmapped.map((row) => (
                    <tr key={`${row.sourceSystem}-${row.aliasNormalized}`} className="border-b border-navy/5">
                      <td className="px-4 py-3 font-semibold text-navy">{row.alias}</td>
                      <td className="px-4 py-3 text-navy/70">{row.sourceSystem}</td>
                      <td className="px-4 py-3 text-navy/70">{row.occurrences}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => prefillFromUnmapped(row)}
                          className="rounded-lg border border-navy/15 px-2.5 py-1 text-xs font-semibold text-navy hover:border-[#C79A2B]"
                        >
                          Propose mapping
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
            </>
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-navy/60">
            <History className="h-4 w-4" />
            Approval and rejection history from alias records (workspace {workspaceId}).
          </div>
          {auditRows.length === 0 ? (
            <div className="rounded-2xl border border-navy/10 bg-white py-12 text-center text-sm text-navy/50">
              No approved or rejected aliases yet.
            </div>
          ) : (
            <div className="space-y-3">
              {auditRows.map((row) => (
                <article key={row.id} className="rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-navy">
                      {row.alias} → {row.canonicalEntityId}
                    </p>
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${statusTone(row.status)}`}>
                      {row.status}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-2 text-xs text-navy/60 sm:grid-cols-2">
                    <div>
                      <dt className="uppercase tracking-widest text-navy/40">Proposed</dt>
                      <dd>
                        {row.proposedBy} · {new Date(row.createdAt).toLocaleString()}
                      </dd>
                    </div>
                    {row.status === "approved" && (
                      <div>
                        <dt className="uppercase tracking-widest text-navy/40">Approved</dt>
                        <dd>
                          {row.approvedBy} · {row.approvedAt ? new Date(row.approvedAt).toLocaleString() : "—"}
                        </dd>
                      </div>
                    )}
                    {row.status === "rejected" && (
                      <div>
                        <dt className="uppercase tracking-widest text-navy/40">Rejected</dt>
                        <dd>
                          {row.rejectedBy} · {row.rejectedAt ? new Date(row.rejectedAt).toLocaleString() : "—"}
                          {row.rejectionReason ? ` · ${row.rejectionReason}` : ""}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="uppercase tracking-widest text-navy/40">Source</dt>
                      <dd>{row.sourceSystem}</dd>
                    </div>
                    {row.notes && (
                      <div className="sm:col-span-2">
                        <dt className="uppercase tracking-widest text-navy/40">Notes</dt>
                        <dd>{row.notes}</dd>
                      </div>
                    )}
                  </dl>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
