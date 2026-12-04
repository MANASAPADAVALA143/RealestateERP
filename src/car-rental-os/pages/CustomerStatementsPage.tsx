import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { deriveInvoicePaymentFields, PHASE_F_AS_OF_DATE } from "../billing";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, btnGhost } from "../ui";

export function CustomerStatementsPage() {
  const { snap } = useCarRentalStore();
  const [customerId, setCustomerId] = useState(snap.customers?.[0]?.id ?? "");

  const statement = useMemo(() => {
    const customer = (snap.customers ?? []).find((c) => c.id === customerId);
    if (!customer) return null;
    const payments = snap.customerPayments ?? [];
    const allocations = snap.paymentAllocations ?? [];
    const invoices = (snap.rentalInvoices ?? [])
      .filter((i) => i.customerId === customerId && i.status !== "Cancelled" && i.status !== "Draft")
      .map((inv) => ({ inv, ...deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE) }));
    const receipts = payments.filter((p) => p.customerId === customerId && p.status === "Posted");
    const outstanding = invoices.reduce((s, r) => s + r.outstanding, 0);
    const invoiced = invoices.reduce((s, r) => s + r.inv.totalAmount, 0);
    const collected = invoices.reduce((s, r) => s + r.amountReceived, 0);
    const notes = (snap.customerNotifications ?? []).filter((n) => n.customerId === customerId);
    return { customer, invoices, receipts, outstanding, invoiced, collected, notes };
  }, [snap, customerId]);

  const exportCsv = () => {
    if (!statement) return;
    const lines = [
      "Type,Reference,Date,Amount,Outstanding",
      ...statement.invoices.map(
        (r) =>
          `Invoice,${r.inv.invoiceNumber},${r.inv.invoiceDate},${r.inv.totalAmount},${r.outstanding}`,
      ),
      ...statement.receipts.map((p) => `Receipt,${p.receiptNumber},${p.paymentDate},${p.amount},`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `statement-${statement.customer.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel title="Customer Statements" subtitle="Invoice + receipt ledger for one customer">
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Customer</span>
            <select
              className="rounded-xl border border-navy/15 px-3 py-2"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              {(snap.customers ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={btnGhost} onClick={exportCsv}>
            Export CSV
          </button>
          <button type="button" className={btnGhost} onClick={() => window.print()}>
            Print statement
          </button>
        </div>
      </Panel>

      {statement && (
        <>
          <Panel title={statement.customer.name} subtitle={`As of ${PHASE_F_AS_OF_DATE}`}>
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded-xl border border-navy/10 p-3">
                <p className="text-xs uppercase text-navy/45">Invoiced</p>
                <p className="font-semibold">{formatMoney(statement.invoiced, "INR")}</p>
              </div>
              <div className="rounded-xl border border-navy/10 p-3">
                <p className="text-xs uppercase text-navy/45">Collected</p>
                <p className="font-semibold">{formatMoney(statement.collected, "INR")}</p>
              </div>
              <div className="rounded-xl border border-navy/10 p-3">
                <p className="text-xs uppercase text-navy/45">Outstanding</p>
                <p className="font-semibold text-[#C79A2B]">{formatMoney(statement.outstanding, "INR")}</p>
              </div>
            </div>
          </Panel>

          <Panel title="Invoices">
            <table className="data-table min-w-[720px]">
              <thead>
                <tr>
                  {["Invoice", "Due", "Total", "Received", "Balance", "Status", ""].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {statement.invoices.map(({ inv, amountReceived, outstanding, collectionStatus }) => (
                  <tr key={inv.id}>
                    <td>{inv.invoiceNumber}</td>
                    <td>{inv.dueDate}</td>
                    <td>{formatMoney(inv.totalAmount, "INR")}</td>
                    <td>{formatMoney(amountReceived, "INR")}</td>
                    <td className="font-semibold">{formatMoney(outstanding, "INR")}</td>
                    <td className="text-xs">{collectionStatus}</td>
                    <td>
                      <Link className="text-[#C79A2B] text-sm" to={`/car-rental-os/rental-billing/${inv.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Receipts">
            <ul className="space-y-2 text-sm">
              {statement.receipts.length === 0 ? (
                <li className="text-navy/50">No receipts.</li>
              ) : (
                statement.receipts.map((p) => (
                  <li key={p.id} className="flex justify-between border-b border-navy/5 py-2">
                    <span>
                      {p.receiptNumber} · {p.paymentDate} · {p.method}
                    </span>
                    <span className="font-semibold">{formatMoney(p.amount, p.currency)}</span>
                  </li>
                ))
              )}
            </ul>
          </Panel>

          <Panel title="Communication history" subtitle={`${statement.notes.length} messages`}>
            <ul className="space-y-2 text-xs text-navy/65">
              {statement.notes.slice(0, 8).map((n) => (
                <li key={n.id}>
                  {n.createdAt.slice(0, 10)} · {n.channel} · {n.eventType} · {n.status}
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
