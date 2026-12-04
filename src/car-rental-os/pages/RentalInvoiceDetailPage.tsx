import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { deriveInvoicePaymentFields, PHASE_F_AS_OF_DATE } from "../billing";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, btnGhost, btnPrimary } from "../ui";

export function RentalInvoiceDetailPage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const { snap, store } = useCarRentalStore();
  const invoice = (snap.rentalInvoices ?? []).find((i) => i.id === invoiceId);
  const payments = snap.customerPayments ?? [];
  const allocations = (snap.paymentAllocations ?? []).filter((a) => a.invoiceId === invoiceId);
  const derived = invoice
    ? deriveInvoicePaymentFields(invoice, snap.paymentAllocations ?? [], payments, PHASE_F_AS_OF_DATE)
    : null;

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"UPI" | "BankTransfer" | "Cash" | "Card" | "Other">("UPI");
  const [reference, setReference] = useState("");
  const [msg, setMsg] = useState("");

  const history = useMemo(() => {
    if (!invoice) return [];
    return allocations
      .map((a) => {
        const p = payments.find((x) => x.id === a.paymentId);
        return p ? { a, p } : null;
      })
      .filter(Boolean) as { a: (typeof allocations)[0]; p: (typeof payments)[0] }[];
  }, [allocations, payments, invoice]);

  if (!invoice || !derived) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-navy/60">Invoice not found.</p>
        <Link to="/car-rental-os/rental-billing" className={btnGhost}>
          Back to billing
        </Link>
      </div>
    );
  }

  const recordPayment = () => {
    const value = Number(amount);
    if (!(value > 0)) {
      setMsg("Enter a positive amount.");
      return;
    }
    if (value - derived.outstanding > 0.009) {
      setMsg("Amount exceeds outstanding.");
      return;
    }
    const res = store.recordCustomerPayment({
      customerId: invoice.customerId,
      paymentDate: PHASE_F_AS_OF_DATE,
      amount: value,
      method,
      reference,
      allocations: [{ invoiceId: invoice.id, amount: value }],
    });
    setMsg(res.ok ? `Receipt ${res.payment.receiptNumber} posted` : res.error);
    if (res.ok) {
      setAmount("");
      setReference("");
    }
  };

  return (
    <div className="space-y-6 print:space-y-3">
      <HoldBanner />
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#C79A2B]">Rental invoice</p>
          <h1 className="font-serif text-3xl text-navy">{invoice.invoiceNumber}</h1>
          <p className="text-sm text-navy/55">
            {invoice.status} · outstanding {formatMoney(derived.outstanding, invoice.currency)}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={() => window.print()}>
            Print / PDF
          </button>
          <Link to="/car-rental-os/rental-billing" className={btnGhost}>
            Back
          </Link>
        </div>
      </div>

      <Panel title="Invoice document" subtitle="Customer rental tax invoice (demo)">
        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <p className="font-semibold text-navy">Bill to</p>
            <p>{invoice.customerName}</p>
            <p className="text-navy/60">{invoice.billingAddress}</p>
            <p className="text-navy/60">GSTIN {invoice.customerGstin || "—"}</p>
          </div>
          <div className="md:text-right">
            <p>Invoice date: {invoice.invoiceDate}</p>
            <p>Due date: {invoice.dueDate}</p>
            <p>Vehicle: {invoice.vehicleLabel} ({invoice.vehicleRegistration})</p>
            <p>Booking: {invoice.bookingCode || "—"}</p>
            <p>
              Rental: {invoice.rentalStart} → {invoice.rentalEnd}
            </p>
          </div>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-navy/10 text-left text-xs uppercase text-navy/45">
              <th className="py-2">Description</th>
              <th>Qty</th>
              <th>Rate</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lineItems.map((l) => (
              <tr key={l.id} className="border-b border-navy/5">
                <td className="py-2">{l.description}</td>
                <td>{l.quantity}</td>
                <td>{formatMoney(l.unitRate, invoice.currency)}</td>
                <td className="text-right">{formatMoney(l.amount, invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span>Taxable</span><span>{formatMoney(invoice.taxableAmount, invoice.currency)}</span></div>
          <div className="flex justify-between"><span>CGST</span><span>{formatMoney(invoice.cgst, invoice.currency)}</span></div>
          <div className="flex justify-between"><span>SGST</span><span>{formatMoney(invoice.sgst, invoice.currency)}</span></div>
          <div className="flex justify-between font-semibold text-navy"><span>Total</span><span>{formatMoney(invoice.totalAmount, invoice.currency)}</span></div>
          <div className="flex justify-between text-navy/70"><span>Received</span><span>{formatMoney(derived.amountReceived, invoice.currency)}</span></div>
          <div className="flex justify-between font-semibold text-[#C79A2B]"><span>Outstanding</span><span>{formatMoney(derived.outstanding, invoice.currency)}</span></div>
        </div>
      </Panel>

      <Panel title="Record payment" subtitle="Upload ≠ paid — receipts update outstanding">
        {derived.outstanding <= 0 ? (
          <p className="text-sm text-emerald-700">Fully settled.</p>
        ) : (
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-sm">
              <span className="mb-1 block text-xs text-navy/45">Amount</span>
              <input
                type="number"
                className="rounded-xl border border-navy/15 px-3 py-2"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={String(derived.outstanding)}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs text-navy/45">Method</span>
              <select className="rounded-xl border border-navy/15 px-3 py-2" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                {["UPI", "BankTransfer", "Cash", "Card", "Other"].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs text-navy/45">Reference</span>
              <input className="rounded-xl border border-navy/15 px-3 py-2" value={reference} onChange={(e) => setReference(e.target.value)} />
            </label>
            <button type="button" className={btnPrimary} onClick={recordPayment}>
              Post receipt
            </button>
          </div>
        )}
        {msg && <p className="mt-3 text-sm text-navy/70">{msg}</p>}
      </Panel>

      <Panel title="Payment history" subtitle={`${history.length} allocation(s)`}>
        {history.length === 0 ? (
          <p className="text-sm text-navy/55">No receipts allocated yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {history.map(({ a, p }) => (
              <li key={a.id} className="flex justify-between rounded-xl border border-navy/10 px-3 py-2">
                <div>
                  <p className="font-medium">{p.receiptNumber}</p>
                  <p className="text-xs text-navy/45">{p.paymentDate} · {p.method} · {p.reference || "—"}</p>
                </div>
                <p className="font-semibold">{formatMoney(a.amount, p.currency)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
