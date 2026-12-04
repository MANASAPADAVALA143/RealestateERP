import { useState } from "react";
import { Link } from "react-router-dom";
import { useCarRentalStore } from "../hooks";
import type { CurrencyCode, Market, OwnershipType, VehicleStatus } from "../types";
import { Field, HoldBanner, MigrationWarningBanner, Panel, StatusPill, btnGhost, btnPrimary, inputClass } from "../ui";

export function VehiclesPage() {
  const { snap, store } = useCarRentalStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: "",
    registrationNumber: "",
    make: "",
    model: "",
    year: new Date().getFullYear(),
    color: "",
    vin: "",
    ownershipType: "CompanyOwned" as OwnershipType,
    ownerId: "" as string,
    market: "india" as Market,
    currency: "INR" as CurrencyCode,
    status: "Available" as VehicleStatus,
    odometerKm: 0,
    insuranceExpiry: "",
    rcExpiry: "",
    notes: "",
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.registrationNumber.trim()) return;
    store.upsertVehicle({
      ...form,
      ownerId: form.ownershipType === "CompanyOwned" ? null : form.ownerId || null,
      currency: form.market === "uae" ? "AED" : form.currency,
    });
    setOpen(false);
  };

  const ownerName = (id: string | null) =>
    id ? snap.owners.find((o) => o.id === id)?.name ?? "—" : "Company-owned";

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <Panel
        title="Fleet register"
        subtitle="Company-owned and third-party vehicles · open a row for full Phase C profile"
        action={
          <button type="button" className={btnPrimary} onClick={() => setOpen((v) => !v)}>
            {open ? "Close form" : "Register vehicle"}
          </button>
        }
      >
        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Fleet code">
              <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </Field>
            <Field label="Registration no.">
              <input className={inputClass} value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} required />
            </Field>
            <Field label="VIN">
              <input className={inputClass} value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
            </Field>
            <Field label="Make">
              <input className={inputClass} value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
            </Field>
            <Field label="Model">
              <input className={inputClass} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            </Field>
            <Field label="Year">
              <input className={inputClass} type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Ownership">
              <select className={inputClass} value={form.ownershipType} onChange={(e) => setForm({ ...form, ownershipType: e.target.value as OwnershipType })}>
                <option value="ThirdParty">Third-party</option>
                <option value="CompanyOwned">Company-owned</option>
              </select>
            </Field>
            <Field label="Owner">
              <select
                className={inputClass}
                disabled={form.ownershipType === "CompanyOwned"}
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
              >
                <option value="">Select owner</option>
                {snap.owners.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}>
                <option>Available</option>
                <option>OnRent</option>
                <option>Reserved</option>
                <option>Maintenance</option>
                <option>Inactive</option>
              </select>
            </Field>
            <Field label="Market">
              <select className={inputClass} value={form.market} onChange={(e) => {
                const market = e.target.value as Market;
                setForm({ ...form, market, currency: market === "uae" ? "AED" : "INR" });
              }}>
                <option value="india">India</option>
                <option value="uae">UAE</option>
              </select>
            </Field>
            <Field label="Odometer (km)">
              <input className={inputClass} type="number" value={form.odometerKm} onChange={(e) => setForm({ ...form, odometerKm: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Insurance expiry">
              <input className={inputClass} type="date" value={form.insuranceExpiry} onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })} />
            </Field>
            <Field label="RC expiry">
              <input className={inputClass} type="date" value={form.rcExpiry} onChange={(e) => setForm({ ...form, rcExpiry: e.target.value })} />
            </Field>
            <div className="md:col-span-3 flex gap-2">
              <button type="submit" className={btnPrimary}>Save vehicle</button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 pr-3 font-semibold">Vehicle</th>
                <th className="py-2 pr-3 font-semibold">Registration</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Market</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {snap.vehicles.map((v) => (
                <tr key={v.id} className="border-b border-navy/5">
                  <td className="py-3 pr-3">
                    <Link className="font-medium text-[#C79A2B]" to={`/car-rental-os/vehicles/${v.id}`}>
                      {v.code}
                    </Link>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-medium text-navy">{v.make} {v.model}</div>
                    <div className="text-xs text-navy/50">
                      {v.year} · {v.category ?? "—"} · {v.odometerKm.toLocaleString()} km
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-navy/80">{v.registrationNumber}</td>
                  <td className="py-3 pr-3 text-navy/70">{ownerName(v.ownerId)}</td>
                  <td className="py-3 pr-3 uppercase text-navy/70">{v.market}</td>
                  <td className="py-3"><StatusPill status={v.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
