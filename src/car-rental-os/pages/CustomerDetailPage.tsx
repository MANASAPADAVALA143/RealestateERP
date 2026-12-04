import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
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

export function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const navigate = useNavigate();
  const { snap, store } = useCarRentalStore();
  const customer = (snap.customers ?? []).find((c) => c.id === customerId);
  const bookings = (snap.bookings ?? [])
    .filter((b) => b.customerId === customerId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const vehicleLabel = (id: string) => {
    const v = snap.vehicles.find((x) => x.id === id);
    return v ? `${v.code} · ${v.registrationNumber}` : id;
  };

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    code: "",
    type: "Individual" as CustomerType,
    name: "",
    legalName: "",
    phone: "",
    email: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    taxId: "",
    licenceNumber: "",
    licenceExpiry: "",
    kycDocumentType: "",
    kycDocumentRef: "",
    kycVerified: false,
    status: "Active" as CustomerStatus,
    notes: "",
    outstandingBalance: 0,
    currency: "INR" as const,
  });
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!customer) return;
    setForm({
      code: customer.code,
      type: customer.type,
      name: customer.name,
      legalName: customer.legalName,
      phone: customer.phone,
      email: customer.email,
      addressLine1: customer.addressLine1,
      addressLine2: customer.addressLine2,
      city: customer.city,
      state: customer.state,
      postalCode: customer.postalCode,
      country: customer.country,
      taxId: customer.taxId,
      licenceNumber: customer.licenceNumber,
      licenceExpiry: customer.licenceExpiry,
      kycDocumentType: customer.kycDocumentType,
      kycDocumentRef: customer.kycDocumentRef,
      kycVerified: customer.kycVerified,
      status: customer.status,
      notes: customer.notes,
      outstandingBalance: customer.outstandingBalance,
      currency: customer.currency === "AED" ? "INR" : "INR",
    });
  }, [customer]);

  if (!customer) {
    return (
      <div className="space-y-4">
        <HoldBanner />
        <Panel title="Customer not found">
          <Link to="/car-rental-os/customers" className="text-sm font-medium text-[#C79A2B]">
            ← Back to customers
          </Link>
        </Panel>
      </div>
    );
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    store.upsertCustomer({ ...form, id: customer.id });
    setEditing(false);
    setMsg("Customer saved.");
  };

  const remove = () => {
    const result = store.deleteCustomer(customer.id);
    if (!result.ok) {
      setMsg(result.error);
      return;
    }
    navigate("/car-rental-os/customers");
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/car-rental-os/customers" className="inline-flex items-center gap-2 text-sm font-medium text-navy/70">
          <ArrowLeft className="h-4 w-4" /> Customers
        </Link>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={() => setEditing((v) => !v)}>
            {editing ? "Cancel" : "Edit"}
          </button>
          <Link to={`/car-rental-os/bookings?customerId=${customer.id}`} className={btnPrimary}>
            New booking
          </Link>
        </div>
      </div>

      <Panel title={customer.name} subtitle={`${customer.code} · ${customer.type}`} action={<StatusPill status={customer.status} />}>
        {msg && <p className="mb-3 text-sm text-navy/70">{msg}</p>}
        {editing ? (
          <form onSubmit={save} className="grid gap-3 md:grid-cols-3">
            <Field label="Code">
              <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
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
            <Field label="Name">
              <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Legal name">
              <input className={inputClass} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Address">
              <input className={inputClass} value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
            </Field>
            <Field label="City">
              <input className={inputClass} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="Licence">
              <input className={inputClass} value={form.licenceNumber} onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })} />
            </Field>
            <Field label="Licence expiry">
              <input className={inputClass} type="date" value={form.licenceExpiry} onChange={(e) => setForm({ ...form, licenceExpiry: e.target.value })} />
            </Field>
            <Field label="KYC type">
              <input className={inputClass} value={form.kycDocumentType} onChange={(e) => setForm({ ...form, kycDocumentType: e.target.value })} />
            </Field>
            <Field label="KYC ref">
              <input className={inputClass} value={form.kycDocumentRef} onChange={(e) => setForm({ ...form, kycDocumentRef: e.target.value })} />
            </Field>
            <Field label="Outstanding">
              <input className={inputClass} type="number" value={form.outstandingBalance} onChange={(e) => setForm({ ...form, outstandingBalance: Number(e.target.value) || 0 })} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-navy md:col-span-2">
              <input type="checkbox" checked={form.kycVerified} onChange={(e) => setForm({ ...form, kycVerified: e.target.checked })} />
              KYC verified (metadata only)
            </label>
            <div className="md:col-span-3 flex flex-wrap gap-2">
              <button type="submit" className={btnPrimary}>
                Save
              </button>
              <button type="button" className={btnGhost} onClick={remove}>
                Delete customer
              </button>
            </div>
          </form>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            {[
              ["Legal name", customer.legalName || "—"],
              ["Phone", customer.phone || "—"],
              ["Email", customer.email || "—"],
              ["Address", `${customer.addressLine1}${customer.city ? `, ${customer.city}` : ""}`],
              ["Tax ID", customer.taxId || "—"],
              ["Licence", customer.licenceNumber || "—"],
              ["Licence expiry", customer.licenceExpiry || "—"],
              ["KYC", `${customer.kycDocumentType || "—"} · ${customer.kycDocumentRef || "—"}`],
              ["KYC verified", customer.kycVerified ? "Yes" : "No"],
              ["Outstanding", formatMoney(customer.outstandingBalance, customer.currency)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-navy/10 px-3 py-2">
                <p className="text-[10px] uppercase tracking-[0.14em] text-navy/45">{label}</p>
                <p className="mt-1 font-medium text-navy">{value}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Rental / booking history" subtitle="Phase C bookings · no rental agreements yet">
        <ul className="space-y-2 text-sm">
          {bookings.map((b) => (
            <li key={b.id} className="flex items-center justify-between rounded-xl border border-navy/10 px-3 py-2">
              <div>
                <p className="font-medium text-navy">{b.code}</p>
                <p className="text-xs text-navy/50">
                  {vehicleLabel(b.vehicleId)} · {b.startDate} → {b.endDate}
                </p>
              </div>
              <div className="text-right">
                <StatusPill status={b.status} />
                <p className="mt-1 text-xs font-semibold">{formatMoney(b.totalAmount, b.currency)}</p>
              </div>
            </li>
          ))}
          {!bookings.length && <p className="text-sm text-navy/50">No bookings for this customer.</p>}
        </ul>
      </Panel>
    </div>
  );
}
