import { useState } from "react";
import { useCarRentalStore } from "../hooks";
import type { Market, OwnerStatus } from "../types";
import { Field, HoldBanner, Panel, StatusPill, btnGhost, btnPrimary, inputClass } from "../ui";

const empty = {
  code: "",
  name: "",
  legalName: "",
  taxId: "",
  phone: "",
  email: "",
  bankAccountName: "",
  bankAccountNumberMasked: "",
  bankIfscOrIban: "",
  market: "india" as Market,
  status: "Active" as OwnerStatus,
  notes: "",
};

export function OwnersPage() {
  const { snap, store } = useCarRentalStore();
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return;
    store.upsertOwner({ ...form });
    setForm(empty);
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Third-party vehicle owners"
        subtitle="Onboarding for fixed monthly rent partners (India & UAE)"
        action={
          <button type="button" className={btnPrimary} onClick={() => setOpen((v) => !v)}>
            {open ? "Close form" : "Add owner"}
          </button>
        }
      >
        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-2">
            <Field label="Owner code">
              <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </Field>
            <Field label="Display name">
              <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label="Legal name">
              <input className={inputClass} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
            </Field>
            <Field label="Tax ID (GSTIN / TRN)">
              <input className={inputClass} value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className={inputClass} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Market">
              <select className={inputClass} value={form.market} onChange={(e) => setForm({ ...form, market: e.target.value as Market })}>
                <option value="india">India</option>
                <option value="uae">UAE</option>
              </select>
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as OwnerStatus })}>
                <option>Draft</option>
                <option>Active</option>
                <option>Suspended</option>
                <option>Closed</option>
              </select>
            </Field>
            <Field label="Bank account name">
              <input className={inputClass} value={form.bankAccountName} onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })} />
            </Field>
            <Field label="Account (masked)">
              <input className={inputClass} value={form.bankAccountNumberMasked} onChange={(e) => setForm({ ...form, bankAccountNumberMasked: e.target.value })} placeholder="****1234" />
            </Field>
            <Field label="IFSC / IBAN">
              <input className={inputClass} value={form.bankIfscOrIban} onChange={(e) => setForm({ ...form, bankIfscOrIban: e.target.value })} />
            </Field>
            <Field label="Notes">
              <input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className={btnPrimary}>Save owner</button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Market</th>
                <th className="py-2 pr-3 font-semibold">Tax ID</th>
                <th className="py-2 pr-3 font-semibold">Bank</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {snap.owners.map((o) => (
                <tr key={o.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3 font-medium text-navy">{o.code}</td>
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy">{o.name}</div>
                    <div className="text-xs text-navy/50">{o.email || o.phone}</div>
                  </td>
                  <td className="py-3 pr-3 uppercase text-navy/70">{o.market}</td>
                  <td className="py-3 pr-3 text-navy/70">{o.taxId || "—"}</td>
                  <td className="py-3 pr-3 text-navy/70">
                    {o.bankAccountNumberMasked || "—"}
                    <div className="text-xs text-navy/40">{o.bankIfscOrIban}</div>
                  </td>
                  <td className="py-3"><StatusPill status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
