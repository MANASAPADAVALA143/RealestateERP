import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { computePhaseFBillingKpis } from "../billing";
import { computeDashboardKpis, formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, InrFleetCaveatNote, KpiTile, MigrationWarningBanner, Panel, RevenueCaveatNote, StatusPill } from "../ui";

export function FinanceDashboardPage() {
  const { snap } = useCarRentalStore();
  const kpis = computeDashboardKpis(snap);
  const billing = computePhaseFBillingKpis(snap);
  const companyIds = new Set(
    snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned" && v.currency === "INR").map((v) => v.id),
  );
  const receivables = (snap.receivables ?? []).filter((r) => companyIds.has(r.vehicleId));
  const deposits = (snap.depositsHeld ?? []).filter((d) => companyIds.has(d.vehicleId));

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <Panel
        title="Finance overview"
        subtitle={`${kpis.period} · company-owned INR fleet · local demo records only`}
      >
        <div className="mb-4 space-y-2">
          <RevenueCaveatNote period={kpis.period} />
          <InrFleetCaveatNote />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Rental revenue" value={formatMoney(kpis.monthlyRevenue, kpis.currency)} accent="green" />
          <KpiTile label="Operating expenses" value={formatMoney(kpis.operatingExpenses, kpis.currency)} accent="red" />
          <KpiTile label="Estimated contribution" value={formatMoney(kpis.estimatedContribution, kpis.currency)} accent="gold" />
          <KpiTile label="Deposits held" value={formatMoney(kpis.depositsHeld, kpis.currency)} sub="Refundable liability" accent="blue" />
        </div>
      </Panel>

      <Panel
        title="Phase F · December billing & collections"
        subtitle={`${billing.period} · as-of ${billing.asOf} · separate from March P&L revenue`}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Invoiced" value={formatMoney(billing.totalInvoiced, "INR")} sub={`${billing.invoiceCount} invoices`} accent="gold" />
          <KpiTile label="Collected" value={formatMoney(billing.totalCollected, "INR")} sub={`Rate ${billing.collectionRate}%`} accent="green" />
          <KpiTile label="Outstanding" value={formatMoney(billing.totalOutstanding, "INR")} sub={`${billing.partiallyPaidCount} partial`} accent="red" />
          <KpiTile label="Overdue" value={formatMoney(billing.overdueOutstanding, "INR")} sub={`${billing.overdueCount} invoices`} accent="gold" />
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link to="/car-rental-os/accounts-receivable" className="font-medium text-[#C79A2B]">
            AR register →
          </Link>
          <Link to="/car-rental-os/collections" className="font-medium text-[#C79A2B]">
            Collections →
          </Link>
          <Link to="/car-rental-os/invoice-intelligence?mode=customer" className="font-medium text-[#C79A2B]">
            Customer invoice upload →
          </Link>
          <Link to="/car-rental-os/receivables-agent" className="font-medium text-[#C79A2B]">
            Collections agent →
          </Link>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Legacy March receivables (read-only seed)" subtitle="Phase B seed — not Phase F ledger">
          {receivables.length === 0 ? (
            <p className="text-sm text-navy/60">No receivables in demo seed.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {receivables.map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-xl border border-navy/10 px-3 py-2">
                  <div>
                    <p className="font-medium text-navy">{r.customerName}</p>
                    <p className="text-xs text-navy/45">{r.invoiceRef} · due {r.dueDate}</p>
                  </div>
                  <div className="text-right">
                    <StatusPill status={r.status === "Overdue" ? "Payable" : "Active"} />
                    <p className="mt-1 font-semibold">{formatMoney(r.amount, r.currency)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-navy/50">
            Open total {formatMoney(kpis.receivablesOpen, kpis.currency)} · overdue{" "}
            {formatMoney(kpis.receivablesOverdue, kpis.currency)}
          </p>
        </Panel>

        <Panel title="Security deposits held" subtitle="Separately identifiable from rental revenue">
          <ul className="space-y-2 text-sm">
            {deposits.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded-xl border border-navy/10 px-3 py-2">
                <div>
                  <p className="font-medium text-navy">{d.customerName}</p>
                  <p className="text-xs text-navy/45">Held since {d.heldSince}</p>
                </div>
                <p className="font-semibold text-navy">{formatMoney(d.amount, d.currency)}</p>
              </li>
            ))}
          </ul>
          <Link to="/car-rental-os/profitability" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[#C79A2B]">
            Vehicle profitability <ArrowRight className="h-3 w-3" />
          </Link>
        </Panel>
      </div>

      <Panel title="Controls" subtitle="Phase B posture">
        <ul className="list-disc space-y-2 pl-5 text-sm text-navy/75">
          <li>Primary demo model is company-owned fleet renting to customers.</li>
          <li>Legacy M1 owner-rent pages remain under Legacy (M1) navigation.</li>
          <li>Deposits are not recognised as rental revenue in these KPIs.</li>
          <li>No prototype invoices are posted into production property AR/FIN ledgers.</li>
        </ul>
      </Panel>
    </div>
  );
}
