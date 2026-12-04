import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  computePhaseFBillingKpis,
  deriveInvoicePaymentFields,
  PHASE_F_AS_OF_DATE,
  type CollectionStatus,
} from "../billing";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, KpiTile, Panel } from "../ui";

export function AccountsReceivablePage() {
  const { snap } = useCarRentalStore();
  const kpis = computePhaseFBillingKpis(snap);
  const [statusFilter, setStatusFilter] = useState<"" | CollectionStatus>("");
  const [customerFilter, setCustomerFilter] = useState("");

  const rows = useMemo(() => {
    const payments = snap.customerPayments ?? [];
    const allocations = snap.paymentAllocations ?? [];
    return (snap.rentalInvoices ?? [])
      .filter((i) => i.status !== "Draft" && i.status !== "Cancelled" && i.status !== "PendingReview")
      .map((inv) => ({ inv, ...deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE) }))
      .filter((r) => !statusFilter || r.collectionStatus === statusFilter)
      .filter((r) => !customerFilter || r.inv.customerId === customerFilter)
      .sort((a, b) => b.outstanding - a.outstanding || a.inv.dueDate.localeCompare(b.inv.dueDate));
  }, [snap, statusFilter, customerFilter]);

  const customers = snap.customers ?? [];

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel title="Accounts Receivable" subtitle={`Customer collection overview · as-of ${PHASE_F_AS_OF_DATE}`}>
        <p className="mb-4 text-sm text-navy/60">
          Derived from December Phase F invoices and receipts only. March legacy receivables remain on Finance Overview as read-only seed.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Total invoiced" value={formatMoney(kpis.totalInvoiced, "INR")} accent="gold" />
          <KpiTile label="Collected" value={formatMoney(kpis.totalCollected, "INR")} accent="green" />
          <KpiTile label="Outstanding" value={formatMoney(kpis.totalOutstanding, "INR")} accent="red" />
          <KpiTile label="Overdue invoices" value={String(kpis.overdueCount)} sub={`₹${kpis.overdueOutstanding.toLocaleString("en-IN")}`} accent="gold" />
        </div>
      </Panel>

      <Panel title="Receivable ageing" subtitle="Outstanding by due-date age">
        <div className="grid gap-3 sm:grid-cols-5 text-sm">
          {(
            [
              ["Not yet due", kpis.ageing.NotYetDue],
              ["1–30 days", kpis.ageing["1-30"]],
              ["31–60 days", kpis.ageing["31-60"]],
              ["61–90 days", kpis.ageing["61-90"]],
              ["Above 90", kpis.ageing["90+"]],
            ] as const
          ).map(([label, amt]) => (
            <div key={label} className="rounded-xl border border-navy/10 px-3 py-3">
              <p className="text-xs uppercase tracking-wide text-navy/45">{label}</p>
              <p className="mt-1 font-semibold tabular-nums">{formatMoney(amt, "INR")}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Customer collection register" subtitle={`${rows.length} invoices`}>
        <div className="mb-4 flex flex-wrap gap-3">
          <select className="rounded-xl border border-navy/15 px-3 py-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
            <option value="">All statuses</option>
            {["NotDue", "DueToday", "PartiallyPaid", "Overdue", "FullyPaid"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="rounded-xl border border-navy/15 px-3 py-2 text-sm" value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)}>
            <option value="">All customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <Link to="/car-rental-os/collections" className="text-sm font-medium text-[#C79A2B] self-center">
            Record collection →
          </Link>
          <Link to="/car-rental-os/customer-statements" className="text-sm font-medium text-[#C79A2B] self-center">
            Customer statements →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead>
              <tr>
                {["Customer", "Invoice", "Due", "Amount", "Received", "Balance", "Ageing", "Status", ""].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ inv, amountReceived, outstanding, collectionStatus, ageingBucket, daysOverdue }) => (
                <tr key={inv.id}>
                  <td className="font-medium">{inv.customerName}</td>
                  <td>{inv.invoiceNumber}</td>
                  <td>{inv.dueDate}</td>
                  <td className="tabular-nums">{formatMoney(inv.totalAmount, "INR")}</td>
                  <td className="tabular-nums">{formatMoney(amountReceived, "INR")}</td>
                  <td className="tabular-nums font-semibold">{formatMoney(outstanding, "INR")}</td>
                  <td className="text-xs">{ageingBucket}{daysOverdue ? ` · ${daysOverdue}d` : ""}</td>
                  <td className="text-xs font-medium">{collectionStatus}</td>
                  <td>
                    <Link to={`/car-rental-os/rental-billing/${inv.id}`} className="text-[#C79A2B] text-sm">
                      Open
                    </Link>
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
