import { currentPeriod, formatMoney, sumSettlementsPayable, vehicleProfitabilityForPeriod } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, KpiTile, Panel } from "../ui";

export function FinanceDashboardPage() {
  const { snap } = useCarRentalStore();
  const period = currentPeriod();
  const rows = vehicleProfitabilityForPeriod(
    snap.vehicles,
    snap.owners,
    snap.agreements,
    snap.income,
    snap.expenses,
    period,
  );

  const inr = rows.filter((r) => r.currency === "INR");
  const aed = rows.filter((r) => r.currency === "AED");
  const sum = (list: typeof rows, key: "income" | "ownerRent" | "expenses" | "profit") =>
    list.reduce((s, r) => s + r[key], 0);

  const openPayables = snap.settlements.filter((s) => s.status === "Payable");
  const depositNote =
    "Security deposits and customer AR remain separately identifiable in later billing milestones — not posted to property ledgers.";

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel title="Rental finance dashboard" subtitle={`Fixed-owner-rent view · ${period} · demo workspace only`}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="INR rental income" value={formatMoney(sum(inr, "income"), "INR")} accent="green" />
          <KpiTile label="INR owner rent cost" value={formatMoney(sum(inr, "ownerRent"), "INR")} accent="gold" />
          <KpiTile label="INR vehicle expenses" value={formatMoney(sum(inr, "expenses"), "INR")} accent="red" />
          <KpiTile label="INR fleet profit" value={formatMoney(sum(inr, "profit"), "INR")} accent="blue" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="AED rental income" value={formatMoney(sum(aed, "income"), "AED")} accent="green" />
          <KpiTile label="AED owner rent cost" value={formatMoney(sum(aed, "ownerRent"), "AED")} accent="gold" />
          <KpiTile label="AED vehicle expenses" value={formatMoney(sum(aed, "expenses"), "AED")} accent="red" />
          <KpiTile label="AED fleet profit" value={formatMoney(sum(aed, "profit"), "AED")} accent="blue" />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Owner payables (open)" subtitle="Separately identifiable from customer receivables">
          {openPayables.length === 0 ? (
            <p className="text-sm text-navy/60">No open payables. Generate settlements for the period.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {openPayables.map((s) => {
                const owner = snap.owners.find((o) => o.id === s.ownerId)?.name ?? s.ownerId;
                return (
                  <li key={s.id} className="flex items-center justify-between rounded-xl border border-navy/10 px-3 py-2">
                    <span className="text-navy">{owner} · {s.period}</span>
                    <span className="font-semibold text-navy">{formatMoney(s.netPayable, s.currency)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-navy/50">
            Aggregate open (INR-labelled KPI on Command Centre uses INR total helper):{" "}
            {formatMoney(sumSettlementsPayable(snap.settlements), "INR")} — see Settlements for AED lines.
          </p>
        </Panel>
        <Panel title="Financial controls (M1 posture)" subtitle="Foundation for Rental CFO Command Centre">
          <ul className="list-disc space-y-2 pl-5 text-sm text-navy/75">
            <li>Fixed owner rent payable tracked per vehicle agreement and period.</li>
            <li>Vehicle income and expenses kept on the same vehicle record for profitability.</li>
            <li>Company-owned vehicles have zero owner rent.</li>
            <li>{depositNote}</li>
            <li>No prototype invoices posted into existing production AR/FIN ledgers.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
