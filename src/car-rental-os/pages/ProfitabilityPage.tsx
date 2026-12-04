import { useState } from "react";
import { formatMoney, resolveDemoPeriod, vehicleProfitabilityForPeriod } from "../calc";
import { useCarRentalStore } from "../hooks";
import { Field, HoldBanner, Panel, inputClass } from "../ui";

export function ProfitabilityPage() {
  const { snap } = useCarRentalStore();
  const [period, setPeriod] = useState(() => resolveDemoPeriod(snap));
  const companyFirst = [...snap.vehicles].sort((a, b) => {
    if (a.ownershipType === b.ownershipType) return a.code.localeCompare(b.code);
    return a.ownershipType === "CompanyOwned" ? -1 : 1;
  });
  const rows = vehicleProfitabilityForPeriod(
    companyFirst,
    snap.owners,
    snap.agreements,
    snap.income,
    snap.expenses,
    period,
  );

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Vehicle-wise profitability"
        subtitle="Company fleet contribution uses income − opex (owner rent is ₹0). Legacy third-party rows still subtract fixed owner rent."
        action={
          <Field label="Period">
            <input className={inputClass} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </Field>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Vehicle</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Income</th>
                <th className="py-2 pr-3 font-semibold">Owner rent</th>
                <th className="py-2 pr-3 font-semibold">Expenses</th>
                <th className="py-2 font-semibold">Profit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.vehicleId} className="border-b border-navy/5">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy">{r.vehicleCode}</div>
                    <div className="text-xs text-navy/50">{r.registrationNumber}</div>
                  </td>
                  <td className="py-3 pr-3 text-navy/70">{r.ownerName}</td>
                  <td className="py-3 pr-3">{formatMoney(r.income, r.currency)}</td>
                  <td className="py-3 pr-3">{formatMoney(r.ownerRent, r.currency)}</td>
                  <td className="py-3 pr-3">{formatMoney(r.expenses, r.currency)}</td>
                  <td className={`py-3 font-semibold ${r.profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {formatMoney(r.profit, r.currency)}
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
