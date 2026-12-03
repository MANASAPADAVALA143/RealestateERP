import { useState } from "react";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import type { AgreementStatus, CurrencyCode, Market } from "../types";
import { Field, HoldBanner, Panel, StatusPill, btnGhost, btnPrimary, inputClass } from "../ui";

export function AgreementsPage() {
  const { snap, store } = useCarRentalStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: "",
    ownerId: "",
    vehicleId: "",
    market: "india" as Market,
    currency: "INR" as CurrencyCode,
    monthlyRentFixed: 0,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    paymentDayOfMonth: 5,
    status: "Active" as AgreementStatus,
    notes: "",
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code || !form.ownerId || !form.vehicleId || form.monthlyRentFixed <= 0) return;
    store.upsertAgreement({
      ...form,
      endDate: form.endDate || null,
      currency: form.market === "uae" ? "AED" : form.currency,
    });
    setOpen(false);
  };

  const labelOwner = (id: string) => snap.owners.find((o) => o.id === id)?.name ?? id;
  const labelVehicle = (id: string) => {
    const v = snap.vehicles.find((x) => x.id === id);
    return v ? `${v.code} · ${v.registrationNumber}` : id;
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Fixed monthly owner rent agreements"
        subtitle="Revenue sharing is excluded from this release — payable = fixed rent only"
        action={
          <button type="button" className={btnPrimary} onClick={() => setOpen((v) => !v)}>
            {open ? "Close form" : "New agreement"}
          </button>
        }
      >
        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Agreement code">
              <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </Field>
            <Field label="Owner">
              <select className={inputClass} value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })} required>
                <option value="">Select</option>
                {snap.owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Vehicle">
              <select className={inputClass} value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} required>
                <option value="">Select</option>
                {snap.vehicles.filter((v) => v.ownershipType === "ThirdParty").map((v) => (
                  <option key={v.id} value={v.id}>{v.code} · {v.registrationNumber}</option>
                ))}
              </select>
            </Field>
            <Field label="Fixed monthly rent">
              <input className={inputClass} type="number" min={1} step="0.01" value={form.monthlyRentFixed || ""} onChange={(e) => setForm({ ...form, monthlyRentFixed: Number(e.target.value) || 0 })} required />
            </Field>
            <Field label="Market">
              <select className={inputClass} value={form.market} onChange={(e) => {
                const market = e.target.value as Market;
                setForm({ ...form, market, currency: market === "uae" ? "AED" : "INR" });
              }}>
                <option value="india">India (INR)</option>
                <option value="uae">UAE (AED)</option>
              </select>
            </Field>
            <Field label="Payment day">
              <input className={inputClass} type="number" min={1} max={28} value={form.paymentDayOfMonth} onChange={(e) => setForm({ ...form, paymentDayOfMonth: Number(e.target.value) || 1 })} />
            </Field>
            <Field label="Start date">
              <input className={inputClass} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
            </Field>
            <Field label="End date (optional)">
              <input className={inputClass} type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AgreementStatus })}>
                <option>Draft</option>
                <option>Active</option>
                <option>Expired</option>
                <option>Terminated</option>
              </select>
            </Field>
            <div className="md:col-span-3 flex gap-2">
              <button type="submit" className={btnPrimary}>Save agreement</button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Vehicle</th>
                <th className="py-2 pr-3 font-semibold">Fixed rent / mo</th>
                <th className="py-2 pr-3 font-semibold">Start</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {snap.agreements.map((a) => (
                <tr key={a.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3 font-medium text-navy">{a.code}</td>
                  <td className="py-3 pr-3 text-navy/80">{labelOwner(a.ownerId)}</td>
                  <td className="py-3 pr-3 text-navy/80">{labelVehicle(a.vehicleId)}</td>
                  <td className="py-3 pr-3 font-medium text-navy">{formatMoney(a.monthlyRentFixed, a.currency)}</td>
                  <td className="py-3 pr-3 text-navy/70">{a.startDate}</td>
                  <td className="py-3"><StatusPill status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
