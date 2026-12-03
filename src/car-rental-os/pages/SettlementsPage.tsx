import { useState } from "react";
import { currentPeriod, formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { Field, HoldBanner, Panel, StatusPill, btnPrimary, inputClass } from "../ui";

export function SettlementsPage() {
  const { snap, store } = useCarRentalStore();
  const [period, setPeriod] = useState(currentPeriod());
  const [message, setMessage] = useState("");

  const generate = () => {
    const created = store.generateSettlementsForPeriod(period);
    setMessage(
      created.length
        ? `Created ${created.length} fixed-rent payable(s) for ${period}.`
        : `No new payables for ${period} (already generated or no covering agreements).`,
    );
  };

  const ownerName = (id: string) => snap.owners.find((o) => o.id === id)?.name ?? id;
  const vehicleCode = (id: string) => snap.vehicles.find((v) => v.id === id)?.code ?? id;

  const rows = [...snap.settlements].sort((a, b) => b.period.localeCompare(a.period));

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Owner settlements"
        subtitle="Fixed monthly rent payables — not posted to production AR/FIN ledgers"
        action={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Period">
              <input className={inputClass} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
            </Field>
            <button type="button" className={btnPrimary} onClick={generate}>
              Generate fixed rent payables
            </button>
          </div>
        }
      >
        {message && <p className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{message}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Period</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Vehicle</th>
                <th className="py-2 pr-3 font-semibold">Fixed rent</th>
                <th className="py-2 pr-3 font-semibold">Deductions</th>
                <th className="py-2 pr-3 font-semibold">Net payable</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3 font-medium text-navy">{s.period}</td>
                  <td className="py-3 pr-3 text-navy/80">{ownerName(s.ownerId)}</td>
                  <td className="py-3 pr-3 text-navy/80">{vehicleCode(s.vehicleId)}</td>
                  <td className="py-3 pr-3">{formatMoney(s.fixedRentAmount, s.currency)}</td>
                  <td className="py-3 pr-3">{formatMoney(s.deductions, s.currency)}</td>
                  <td className="py-3 pr-3 font-semibold text-navy">{formatMoney(s.netPayable, s.currency)}</td>
                  <td className="py-3 pr-3"><StatusPill status={s.status} /></td>
                  <td className="py-3">
                    {s.status === "Payable" ? (
                      <button
                        type="button"
                        className="text-sm font-semibold text-[#C79A2B] hover:underline"
                        onClick={() => store.markSettlementPaid(s.id)}
                      >
                        Mark paid
                      </button>
                    ) : (
                      <span className="text-xs text-navy/40">{s.paidOn ?? "—"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
