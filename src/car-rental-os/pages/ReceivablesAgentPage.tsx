import { useState } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, btnGhost, btnPrimary } from "../ui";

export function ReceivablesAgentPage() {
  const { snap, store } = useCarRentalStore();
  const [msg, setMsg] = useState("");
  const rows = [...(snap.collectionInvestigations ?? [])].sort((a, b) => b.daysOverdue - a.daysOverdue);

  const run = () => {
    const created = store.runCollectionAgent();
    setMsg(created.length ? `Created ${created.length} recommendation(s)` : "No new overdue/partial cases.");
  };

  const approve = (id: string) => {
    const res = store.approveCollectionRecommendation(id);
    setMsg(res.ok ? "Approved — overdue notification queued (simulated)" : res.error);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="AI Receivables & Collections Agent"
        subtitle="Rule-based simulated intelligence — not a live LLM"
      >
        <p className="mb-3 text-sm text-navy/60">
          Monitors Phase F outstanding invoices, prepares WhatsApp/email drafts, and requires human approval
          before sending simulated notifications.
        </p>
        <button type="button" className={btnPrimary} onClick={run}>
          Run collection scan
        </button>
        {msg && <p className="mt-3 text-sm text-navy/70">{msg}</p>}
      </Panel>

      <Panel title="Recommendations" subtitle={`${rows.length} investigations`}>
        {rows.length === 0 ? (
          <p className="text-sm text-navy/55">No investigations yet. Run a scan.</p>
        ) : (
          <ul className="space-y-4">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-navy/10 p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy">
                      {r.customerName} · {r.invoiceNumber}
                    </p>
                    <p className="text-xs text-navy/50">
                      {r.priority} · {r.daysOverdue}d overdue · due {r.dueDate} · {r.status}
                    </p>
                  </div>
                  <p className="font-semibold text-[#C79A2B]">{formatMoney(r.outstanding, "INR")}</p>
                </div>
                <p className="mt-2 text-sm text-navy/75">{r.reason}</p>
                <p className="mt-1 text-sm font-medium text-navy">{r.recommendedAction}</p>
                <ul className="mt-2 list-disc pl-5 text-xs text-navy/55">
                  {r.evidence.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-[#F8F6F0] p-2 text-xs">{r.draftWhatsApp}</pre>
                <p className="mt-2 text-[11px] text-navy/40">{r.confidenceNote}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.status === "Recommended" && (
                    <button type="button" className={btnPrimary} onClick={() => approve(r.id)}>
                      Approve & queue reminder
                    </button>
                  )}
                  <Link to={`/car-rental-os/rental-billing/${r.invoiceId}`} className={btnGhost}>
                    Open invoice
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
