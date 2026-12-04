import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import type { CustomerStatus, CustomerType } from "../types";
import {
  Field,
  HoldBanner,
  MigrationWarningBanner,
  Panel,
  StatusPill,
  btnGhost,
  btnPrimary,
  inputClass,
} from "../ui";

const emptyForm = {
  code: "",
  type: "Individual" as CustomerType,
  name: "",
  legalName: "",
  phone: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "Hyderabad",
  state: "Telangana",
  postalCode: "",
  country: "India",
  taxId: "",
  licenceNumber: "",
  licenceExpiry: "",
  kycDocumentType: "Driving Licence",
  kycDocumentRef: "",
  kycVerified: false,
  status: "Active" as CustomerStatus,
  notes: "",
  outstandingBalance: 0,
  currency: "INR" as const,
};

export function CustomersPage() {
  const { snap, store } = useCarRentalStore();
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | CustomerType>("All");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const customers = useMemo(() => {
    const list = snap.customers ?? [];
    return list.filter((c) => {
      if (typeFilter !== "All" && c.type !== typeFilter) return false;
      if (!q.trim()) return true;
      const hay = `${c.code} ${c.name} ${c.email} ${c.phone} ${c.city}`.toLowerCase();
      return hay.includes(q.trim().toLowerCase());
    });
  }, [snap.customers, q, typeFilter]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.code.trim() || !form.name.trim()) {
      setError("Code and name are required.");
      return;
    }
    store.upsertCustomer({ ...form });
    setForm(emptyForm);
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <Panel
        title="Customers"
        subtitle="Individual and corporate records · KYC metadata only (no OCR)"
        action={
          <button type="button" className={btnPrimary} onClick={() => setOpen((v) => !v)}>
            {open ? "Close form" : "Add customer"}
          </button>
        }
      >
        <div className="mb-4 flex flex-wrap gap-3">
          <input
            className={`${inputClass} max-w-xs`}
            placeholder="Search name, code, phone…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className={`${inputClass} max-w-[160px]`} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "All" | CustomerType)}>
            <option value="All">All types</option>
            <option value="Individual">Individual</option>
            <option value="Corporate">Corporate</option>
          </select>
        </div>

        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Code">
              <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </Field>
            <Field label="Type">
              <select className={inputClass} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CustomerType })}>
                <option>Individual</option>
                <option>Corporate</option>
              </select>
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CustomerStatus })}>
                <option>Active</option>
                <option>Inactive</option>
                <option>Blocked</option>
              </select>
            </Field>
            <Field label="Display name">
              <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label="Legal name">
              <input className={inputClass} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className={inputClass} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Address line 1">
              <input className={inputClass} value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
            </Field>
            <Field label="City">
              <input className={inputClass} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="Licence no.">
              <input className={inputClass} value={form.licenceNumber} onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })} />
            </Field>
            <Field label="Licence expiry">
              <input className={inputClass} type="date" value={form.licenceExpiry} onChange={(e) => setForm({ ...form, licenceExpiry: e.target.value })} />
            </Field>
            <Field label="KYC document type">
              <input className={inputClass} value={form.kycDocumentType} onChange={(e) => setForm({ ...form, kycDocumentType: e.target.value })} />
            </Field>
            <Field label="KYC document ref">
              <input className={inputClass} value={form.kycDocumentRef} onChange={(e) => setForm({ ...form, kycDocumentRef: e.target.value })} />
            </Field>
            <Field label="Outstanding balance">
              <input className={inputClass} type="number" value={form.outstandingBalance} onChange={(e) => setForm({ ...form, outstandingBalance: Number(e.target.value) || 0 })} />
            </Field>
            {error && <p className="md:col-span-3 text-sm text-red-700">{error}</p>}
            <div className="md:col-span-3 flex gap-2">
              <button type="submit" className={btnPrimary}>
                Save customer
              </button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 pr-3 font-semibold">Customer</th>
                <th className="py-2 pr-3 font-semibold">Type</th>
                <th className="py-2 pr-3 font-semibold">Contact</th>
                <th className="py-2 pr-3 font-semibold">Outstanding</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3">
                    <Link className="font-medium text-[#C79A2B]" to={`/car-rental-os/customers/${c.id}`}>
                      {c.code}
                    </Link>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy">{c.name}</div>
                    <div className="text-xs text-navy/50">
                      {c.city}
                      {c.kycVerified ? " · KYC verified" : " · KYC pending"}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-navy/70">{c.type}</td>
                  <td className="py-3 pr-3 text-navy/70">
                    <div>{c.phone}</div>
                    <div className="text-xs text-navy/45">{c.email}</div>
                  </td>
                  <td className="py-3 pr-3 font-medium">{formatMoney(c.outstandingBalance, c.currency)}</td>
                  <td className="py-3">
                    <StatusPill status={c.status} />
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
