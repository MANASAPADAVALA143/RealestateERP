import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PHASE_F_AS_OF_DATE, PHASE_F_BILLING_PERIOD, deriveInvoicePaymentFields } from "../billing";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, StatusPill, btnGhost, btnPrimary } from "../ui";

export function RentalBillingPage() {
  const { snap, store } = useCarRentalStore();
  const [msg, setMsg] = useState("");
  const [bookingId, setBookingId] = useState("");

  const invoices = useMemo(() => {
    const payments = snap.customerPayments ?? [];
    const allocations = snap.paymentAllocations ?? [];
    return (snap.rentalInvoices ?? [])
      .map((inv) => ({
        inv,
        ...deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE),
      }))
      .sort((a, b) => b.inv.invoiceDate.localeCompare(a.inv.invoiceDate));
  }, [snap]);

  const eligibleBookings = (snap.bookings ?? []).filter(
    (b) =>
      b.status !== "Cancelled" &&
      b.status !== "Draft" &&
      !(snap.rentalInvoices ?? []).some((i) => i.bookingId === b.id && i.status !== "Cancelled"),
  );

  const generate = () => {
    if (!bookingId) {
      setMsg("Select a booking.");
      return;
    }
    const res = store.createInvoiceFromBooking(bookingId);
    setMsg(res.ok ? `Issued ${res.invoice.invoiceNumber}` : res.error);
    if (res.ok) setBookingId("");
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Rental Billing"
        subtitle={`December 2026 customer invoices · as-of ${PHASE_F_AS_OF_DATE} · separate from March P&L revenue`}
      >
        <p className="mb-4 text-sm text-navy/65">
          Billing period <strong>{PHASE_F_BILLING_PERIOD}</strong>. Invoices drive AR/collections only — they do
          not post into VehicleIncomeEntry (March baseline preserved).
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs uppercase tracking-wide text-navy/45">Generate from booking</span>
            <select
              className="rounded-xl border border-navy/15 bg-white px-3 py-2 text-sm"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
            >
              <option value="">Select eligible booking…</option>
              {eligibleBookings.map((b) => {
                const customer = (snap.customers ?? []).find((c) => c.id === b.customerId);
                return (
                  <option key={b.id} value={b.id}>
                    {b.code} · {customer?.name ?? b.customerId} · {b.startDate}
                  </option>
                );
              })}
            </select>
          </label>
          <button type="button" className={btnPrimary} onClick={generate}>
            Generate invoice
          </button>
          <Link to="/car-rental-os/invoice-intelligence?mode=customer" className={btnGhost}>
            Upload customer invoice
          </Link>
          <Link to="/car-rental-os/accounts-receivable" className={btnGhost}>
            Accounts receivable
          </Link>
        </div>
        {msg && <p className="mt-3 text-sm text-navy/70">{msg}</p>}
      </Panel>

      <Panel title="Invoice register" subtitle={`${invoices.length} invoices`}>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[960px]">
            <thead>
              <tr>
                {["Invoice", "Customer", "Vehicle", "Period", "Total", "Received", "Outstanding", "Status", ""].map(
                  (h) => (
                    <th key={h}>{h}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-navy/50">
                    No rental invoices yet.
                  </td>
                </tr>
              ) : (
                invoices.map(({ inv, amountReceived, outstanding, lifecycleStatus, collectionStatus }) => (
                  <tr key={inv.id}>
                    <td>
                      <p className="font-semibold">{inv.invoiceNumber}</p>
                      <p className="text-xs text-navy/45">{inv.invoiceDate} · due {inv.dueDate}</p>
                    </td>
                    <td>{inv.customerName}</td>
                    <td>
                      <p>{inv.vehicleLabel}</p>
                      <p className="text-xs text-navy/45">{inv.vehicleRegistration}</p>
                    </td>
                    <td className="text-xs">
                      {inv.rentalStart} → {inv.rentalEnd}
                    </td>
                    <td className="tabular-nums">{formatMoney(inv.totalAmount, inv.currency)}</td>
                    <td className="tabular-nums">{formatMoney(amountReceived, inv.currency)}</td>
                    <td className="tabular-nums font-semibold">{formatMoney(outstanding, inv.currency)}</td>
                    <td>
                      <StatusPill status={collectionStatus} />
                      <p className="mt-1 text-[11px] text-navy/50">{lifecycleStatus}</p>
                    </td>
                    <td>
                      <Link className="text-sm text-[#C79A2B]" to={`/car-rental-os/rental-billing/${inv.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
