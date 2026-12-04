import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { deriveInvoicePaymentFields, PHASE_F_AS_OF_DATE } from "../billing";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, Panel, btnPrimary } from "../ui";
import type { PaymentMethod } from "../types";

export function CollectionsPage() {
  const { snap, store } = useCarRentalStore();
  const [customerId, setCustomerId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [reference, setReference] = useState("");
  const [msg, setMsg] = useState("");

  const openInvoices = useMemo(() => {
    const payments = snap.customerPayments ?? [];
    const allocations = snap.paymentAllocations ?? [];
    return (snap.rentalInvoices ?? [])
      .filter((i) => i.customerId === customerId)
      .map((inv) => ({ inv, ...deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE) }))
      .filter((r) => r.outstanding > 0);
  }, [snap, customerId]);

  const selected = openInvoices.find((r) => r.inv.id === invoiceId);

  const submit = () => {
    const value = Number(amount);
    if (!customerId) return setMsg("Select customer.");
    if (!invoiceId) return setMsg("Select invoice.");
    if (!(value > 0)) return setMsg("Enter positive amount.");
    if (selected && value - selected.outstanding > 0.009) return setMsg("Exceeds outstanding.");
    const res = store.recordCustomerPayment({
      customerId,
      paymentDate: PHASE_F_AS_OF_DATE,
      amount: value,
      method,
      reference,
      allocations: [{ invoiceId, amount: value }],
    });
    setMsg(res.ok ? `Posted ${res.payment.receiptNumber}` : res.error);
    if (res.ok) {
      setAmount("");
      setReference("");
    }
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel title="Payment & Collections" subtitle="Allocate verified receipts — never mark paid from upload alone">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Customer</span>
            <select className="w-full rounded-xl border border-navy/15 px-3 py-2" value={customerId} onChange={(e) => { setCustomerId(e.target.value); setInvoiceId(""); }}>
              <option value="">Select…</option>
              {(snap.customers ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Open invoice</span>
            <select className="w-full rounded-xl border border-navy/15 px-3 py-2" value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
              <option value="">Select…</option>
              {openInvoices.map(({ inv, outstanding }) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} · due {inv.dueDate} · bal {outstanding}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Amount</span>
            <input className="w-full rounded-xl border border-navy/15 px-3 py-2" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={selected ? String(selected.outstanding) : ""} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Method</span>
            <select className="w-full rounded-xl border border-navy/15 px-3 py-2" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {["UPI", "BankTransfer", "Cash", "Card", "Other"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-navy/45">Reference</span>
            <input className="w-full rounded-xl border border-navy/15 px-3 py-2" value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
          <div className="flex items-end">
            <button type="button" className={btnPrimary} onClick={submit}>
              Record payment
            </button>
          </div>
        </div>
        {selected && (
          <p className="mt-3 text-sm text-navy/60">
            Selected outstanding: <strong>{formatMoney(selected.outstanding, "INR")}</strong>
          </p>
        )}
        {msg && <p className="mt-3 text-sm text-navy/70">{msg}</p>}
      </Panel>

      <Panel title="Recent receipts" subtitle={`${(snap.customerPayments ?? []).length} payments`}>
        <ul className="space-y-2 text-sm">
          {(snap.customerPayments ?? [])
            .slice()
            .reverse()
            .slice(0, 12)
            .map((p) => (
              <li key={p.id} className="flex justify-between rounded-xl border border-navy/10 px-3 py-2">
                <div>
                  <p className="font-medium">{p.receiptNumber} · {p.customerName}</p>
                  <p className="text-xs text-navy/45">{p.paymentDate} · {p.method} · {p.reference || "—"}</p>
                </div>
                <p className="font-semibold">{formatMoney(p.amount, p.currency)}</p>
              </li>
            ))}
        </ul>
        <Link to="/car-rental-os/accounts-receivable" className="mt-3 inline-block text-sm text-[#C79A2B]">
          View AR register →
        </Link>
      </Panel>
    </div>
  );
}
