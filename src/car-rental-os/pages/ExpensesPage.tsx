import { useState } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import type { CurrencyCode, ExpenseCategory } from "../types";
import { Field, HoldBanner, Panel, btnGhost, btnPrimary, inputClass } from "../ui";

export function ExpensesPage() {
  const { snap, store } = useCarRentalStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    vehicleId: "",
    category: "Maintenance" as ExpenseCategory,
    amount: 0,
    currency: "INR" as CurrencyCode,
    incurredOn: new Date().toISOString().slice(0, 10),
    vendor: "",
    description: "",
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicleId || form.amount <= 0) return;
    const vehicle = snap.vehicles.find((v) => v.id === form.vehicleId);
    store.addExpense({
      ...form,
      currency: vehicle?.currency ?? form.currency,
    });
    setOpen(false);
  };

  const vehicleLabel = (id: string) => {
    const v = snap.vehicles.find((x) => x.id === id);
    return v ? `${v.code} · ${v.registrationNumber}` : id;
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Vehicle expenses"
        subtitle="Maintenance, fuel, insurance and other costs attributed to fleet units"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/car-rental-os/invoice-intelligence" className={btnGhost}>
              Invoice Intelligence
            </Link>
            <button type="button" className={btnPrimary} onClick={() => setOpen((v) => !v)}>
              {open ? "Close form" : "Add expense"}
            </button>
          </div>
        }
      >
        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Vehicle">
              <select className={inputClass} value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} required>
                <option value="">Select</option>
                {snap.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.code} · {v.registrationNumber}</option>
                ))}
              </select>
            </Field>
            <Field label="Category">
              <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                <option>Maintenance</option>
                <option>Fuel</option>
                <option>Insurance</option>
                <option>Registration</option>
                <option>Tyres</option>
                <option>Other</option>
              </select>
            </Field>
            <Field label="Amount">
              <input className={inputClass} type="number" min={0.01} step="0.01" value={form.amount || ""} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) || 0 })} required />
            </Field>
            <Field label="Date">
              <input className={inputClass} type="date" value={form.incurredOn} onChange={(e) => setForm({ ...form, incurredOn: e.target.value })} required />
            </Field>
            <Field label="Vendor">
              <input className={inputClass} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
            </Field>
            <Field label="Description">
              <input className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <div className="md:col-span-3 flex gap-2">
              <button type="submit" className={btnPrimary}>Save expense</button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Date</th>
                <th className="py-2 pr-3 font-semibold">Vehicle</th>
                <th className="py-2 pr-3 font-semibold">Category</th>
                <th className="py-2 pr-3 font-semibold">Vendor</th>
                <th className="py-2 pr-3 font-semibold">Invoice</th>
                <th className="py-2 pr-3 font-semibold">Description</th>
                <th className="py-2 font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {[...snap.expenses].sort((a, b) => b.incurredOn.localeCompare(a.incurredOn)).map((e) => (
                <tr key={e.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3 text-navy/70">{e.incurredOn}</td>
                  <td className="py-3 pr-3 font-medium text-navy">{vehicleLabel(e.vehicleId)}</td>
                  <td className="py-3 pr-3 text-navy/70">{e.category}</td>
                  <td className="py-3 pr-3 text-navy/70">{e.vendor || "—"}</td>
                  <td className="py-3 pr-3 text-navy/70">
                    {e.invoiceNumber || "—"}
                    {e.sourceExtractionId ? (
                      <Link
                        to="/car-rental-os/invoice-intelligence"
                        className="mt-0.5 block text-[11px] font-medium text-[#C79A2B]"
                      >
                        via extraction
                      </Link>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3 text-navy/60">{e.description || "—"}</td>
                  <td className="py-3 font-semibold text-navy">{formatMoney(e.amount, e.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
