import { useState } from "react";
import { NOTIFICATION_SIMULATION_LABEL } from "../notifications";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, btnGhost } from "../ui";

export function NotificationsPage() {
  const { snap, store } = useCarRentalStore();
  const [msg, setMsg] = useState("");
  const notes = [...(snap.customerNotifications ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const retry = (id: string) => {
    const res = store.retryNotification(id);
    setMsg(res.ok ? `Retried → ${res.notification.status}` : res.error);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel title="Notification Centre" subtitle={NOTIFICATION_SIMULATION_LABEL}>
        <p className="text-sm text-navy/60">
          WhatsApp and email are <strong>simulated</strong>. No Meta/SMTP connections. Delivery status is demo-only.
        </p>
        {msg && <p className="mt-2 text-sm text-navy/70">{msg}</p>}
      </Panel>

      <Panel title="Templates" subtitle={`${(snap.notificationTemplates ?? []).length} enabled templates`}>
        <ul className="space-y-2 text-sm">
          {(snap.notificationTemplates ?? []).map((t) => (
            <li key={t.id} className="rounded-xl border border-navy/10 px-3 py-2">
              <p className="font-medium">{t.name}</p>
              <p className="text-xs text-navy/45">{t.eventType} · {t.channel} · {t.enabled ? "Enabled" : "Off"}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Message history" subtitle={`${notes.length} events`}>
        {notes.length === 0 ? (
          <p className="text-sm text-navy/55">No notifications yet.</p>
        ) : (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-xl border border-navy/10 p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy">{n.eventType} · {n.channel}</p>
                    <p className="text-xs text-navy/50">
                      {n.customerName} · {n.recipient} · {n.invoiceNumber || "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium">{n.status}</p>
                    <p className="text-[11px] text-navy/40">retries {n.retryCount}</p>
                  </div>
                </div>
                <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[#F8F6F0] p-2 text-xs text-navy/70">{n.body}</pre>
                {n.status === "FailedSimulated" && (
                  <button type="button" className={`${btnGhost} mt-2`} onClick={() => retry(n.id)}>
                    Retry safely
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
