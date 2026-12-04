import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import type { FuelType, TransmissionType, VehicleCategory, VehicleStatus } from "../types";
import {
  Field,
  HoldBanner,
  InrFleetCaveatNote,
  MigrationWarningBanner,
  Panel,
  StatusPill,
  btnGhost,
  btnPrimary,
  inputClass,
} from "../ui";

export function VehicleDetailPage() {
  const { vehicleId } = useParams<{ vehicleId: string }>();
  const { snap, store } = useCarRentalStore();
  const vehicle = snap.vehicles.find((v) => v.id === vehicleId);
  const maintenance = (snap.maintenanceEvents ?? [])
    .filter((m) => m.vehicleId === vehicleId)
    .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate));
  const bookings = (snap.bookings ?? [])
    .filter((b) => b.vehicleId === vehicleId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const vehicleExpenses = snap.expenses
    .filter((e) => e.vehicleId === vehicleId)
    .sort((a, b) => b.incurredOn.localeCompare(a.incurredOn));
  const customerName = (id: string) => snap.customers?.find((c) => c.id === id)?.name ?? id;

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    code: "",
    registrationNumber: "",
    make: "",
    model: "",
    variant: "",
    year: new Date().getFullYear(),
    color: "",
    vin: "",
    category: "Sedan" as VehicleCategory,
    fuelType: "Petrol" as FuelType,
    transmission: "Manual" as TransmissionType,
    seatingCapacity: 5,
    status: "Available" as VehicleStatus,
    odometerKm: 0,
    purchaseDate: "",
    purchaseValue: 0,
    dailyRate: 1400,
    insuranceExpiry: "",
    rcExpiry: "",
    permitExpiry: "",
    lastServiceDate: "",
    nextServiceDue: "",
    notes: "",
  });

  const [svc, setSvc] = useState({
    serviceDate: "",
    odometerKm: 0,
    description: "",
    vendor: "",
    cost: 0,
  });

  useEffect(() => {
    if (!vehicle) return;
    setForm({
      code: vehicle.code,
      registrationNumber: vehicle.registrationNumber,
      make: vehicle.make,
      model: vehicle.model,
      variant: vehicle.variant ?? "",
      year: vehicle.year,
      color: vehicle.color,
      vin: vehicle.vin,
      category: (vehicle.category ?? "Sedan") as VehicleCategory,
      fuelType: (vehicle.fuelType ?? "Petrol") as FuelType,
      transmission: (vehicle.transmission ?? "Manual") as TransmissionType,
      seatingCapacity: vehicle.seatingCapacity ?? 5,
      status: vehicle.status,
      odometerKm: vehicle.odometerKm,
      purchaseDate: vehicle.purchaseDate ?? "",
      purchaseValue: vehicle.purchaseValue ?? 0,
      dailyRate: vehicle.dailyRate ?? 1400,
      insuranceExpiry: vehicle.insuranceExpiry,
      rcExpiry: vehicle.rcExpiry,
      permitExpiry: vehicle.permitExpiry ?? "",
      lastServiceDate: vehicle.lastServiceDate ?? "",
      nextServiceDue: vehicle.nextServiceDue ?? "",
      notes: vehicle.notes,
    });
    setSvc((s) => ({ ...s, odometerKm: vehicle.odometerKm }));
  }, [vehicle]);

  if (!vehicle) {
    return (
      <div className="space-y-4">
        <HoldBanner />
        <Panel title="Vehicle not found">
          <Link to="/car-rental-os/vehicles" className="text-sm font-medium text-[#C79A2B]">
            ← Back to fleet register
          </Link>
        </Panel>
      </div>
    );
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    store.upsertVehicle({
      ...vehicle,
      ...form,
      ownerId: vehicle.ownerId,
      ownershipType: vehicle.ownershipType,
      market: vehicle.market,
      currency: vehicle.currency,
    });
    setEditing(false);
  };

  const addService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svc.serviceDate || !svc.description.trim()) return;
    store.addMaintenanceEvent({
      vehicleId: vehicle.id,
      serviceDate: svc.serviceDate,
      odometerKm: svc.odometerKm,
      description: svc.description,
      vendor: svc.vendor || "Workshop",
      cost: svc.cost,
      currency: vehicle.currency,
    });
    setSvc({ serviceDate: "", odometerKm: vehicle.odometerKm, description: "", vendor: "", cost: 0 });
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/car-rental-os/vehicles" className="inline-flex items-center gap-2 text-sm font-medium text-navy/70 hover:text-navy">
          <ArrowLeft className="h-4 w-4" /> Fleet register
        </Link>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={() => setEditing((v) => !v)}>
            {editing ? "Cancel edit" : "Edit profile"}
          </button>
          <Link to={`/car-rental-os/bookings?vehicleId=${vehicle.id}`} className={btnPrimary}>
            Bookings
          </Link>
        </div>
      </div>

      <Panel
        title={`${vehicle.code} · ${vehicle.make} ${vehicle.model}`}
        subtitle={`${vehicle.registrationNumber} · ${vehicle.ownershipType === "CompanyOwned" ? "Company-owned" : "Third-party"} · ${vehicle.currency}`}
        action={<StatusPill status={vehicle.status} />}
      >
        {vehicle.currency === "INR" && vehicle.ownershipType === "CompanyOwned" && (
          <div className="mb-4">
            <InrFleetCaveatNote />
          </div>
        )}

        {editing ? (
          <form onSubmit={save} className="grid gap-3 md:grid-cols-3">
            {(
              [
                ["code", "Fleet code"],
                ["registrationNumber", "Registration"],
                ["vin", "VIN"],
                ["make", "Make"],
                ["model", "Model"],
                ["variant", "Variant"],
                ["color", "Colour"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  className={inputClass}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </Field>
            ))}
            <Field label="Year">
              <input className={inputClass} type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Category">
              <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as VehicleCategory })}>
                {["Sedan", "SUV", "MPV", "Hatchback", "Luxury", "Van"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Fuel">
              <select className={inputClass} value={form.fuelType} onChange={(e) => setForm({ ...form, fuelType: e.target.value as FuelType })}>
                {["Petrol", "Diesel", "Hybrid", "Electric", "CNG"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Transmission">
              <select className={inputClass} value={form.transmission} onChange={(e) => setForm({ ...form, transmission: e.target.value as TransmissionType })}>
                <option>Manual</option>
                <option>Automatic</option>
              </select>
            </Field>
            <Field label="Seats">
              <input className={inputClass} type="number" value={form.seatingCapacity} onChange={(e) => setForm({ ...form, seatingCapacity: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}>
                {["Available", "OnRent", "Reserved", "Maintenance", "Inactive"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Odometer (km)">
              <input className={inputClass} type="number" value={form.odometerKm} onChange={(e) => setForm({ ...form, odometerKm: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Daily rate">
              <input className={inputClass} type="number" value={form.dailyRate} onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Purchase date">
              <input className={inputClass} type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
            </Field>
            <Field label="Purchase value">
              <input className={inputClass} type="number" value={form.purchaseValue} onChange={(e) => setForm({ ...form, purchaseValue: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Insurance expiry">
              <input className={inputClass} type="date" value={form.insuranceExpiry} onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })} />
            </Field>
            <Field label="RC expiry">
              <input className={inputClass} type="date" value={form.rcExpiry} onChange={(e) => setForm({ ...form, rcExpiry: e.target.value })} />
            </Field>
            <Field label="Permit expiry">
              <input className={inputClass} type="date" value={form.permitExpiry} onChange={(e) => setForm({ ...form, permitExpiry: e.target.value })} />
            </Field>
            <Field label="Last service">
              <input className={inputClass} type="date" value={form.lastServiceDate} onChange={(e) => setForm({ ...form, lastServiceDate: e.target.value })} />
            </Field>
            <Field label="Next service due">
              <input className={inputClass} type="date" value={form.nextServiceDue} onChange={(e) => setForm({ ...form, nextServiceDue: e.target.value })} />
            </Field>
            <Field label="Notes">
              <input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <div className="md:col-span-3">
              <button type="submit" className={btnPrimary}>
                Save vehicle profile
              </button>
            </div>
          </form>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            {[
              ["Variant", vehicle.variant || "—"],
              ["Category", vehicle.category || "—"],
              ["Fuel", vehicle.fuelType || "—"],
              ["Transmission", vehicle.transmission || "—"],
              ["Seats", String(vehicle.seatingCapacity ?? "—")],
              ["VIN", vehicle.vin || "—"],
              ["Colour / Year", `${vehicle.color} · ${vehicle.year}`],
              ["Odometer", `${vehicle.odometerKm.toLocaleString()} km`],
              ["Daily rate", formatMoney(vehicle.dailyRate ?? 0, vehicle.currency)],
              ["Purchase", vehicle.purchaseDate ? `${vehicle.purchaseDate} · ${formatMoney(vehicle.purchaseValue ?? 0, vehicle.currency)}` : "—"],
              ["Insurance", vehicle.insuranceExpiry || "—"],
              ["RC expiry", vehicle.rcExpiry || "—"],
              ["Permit expiry", vehicle.permitExpiry || "—"],
              ["Last service", vehicle.lastServiceDate || "—"],
              ["Next service", vehicle.nextServiceDue || "—"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-navy/10 px-3 py-2">
                <p className="text-[10px] uppercase tracking-[0.14em] text-navy/45">{label}</p>
                <p className="mt-1 font-medium text-navy">{value}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Service & maintenance history" subtitle="Local demo records">
          <form onSubmit={addService} className="mb-4 grid gap-2 rounded-xl border border-navy/10 bg-[#F8F6F0] p-3 md:grid-cols-2">
            <Field label="Service date">
              <input className={inputClass} type="date" value={svc.serviceDate} onChange={(e) => setSvc({ ...svc, serviceDate: e.target.value })} required />
            </Field>
            <Field label="Odometer">
              <input className={inputClass} type="number" value={svc.odometerKm} onChange={(e) => setSvc({ ...svc, odometerKm: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Description">
              <input className={inputClass} value={svc.description} onChange={(e) => setSvc({ ...svc, description: e.target.value })} required />
            </Field>
            <Field label="Vendor">
              <input className={inputClass} value={svc.vendor} onChange={(e) => setSvc({ ...svc, vendor: e.target.value })} />
            </Field>
            <Field label="Cost">
              <input className={inputClass} type="number" value={svc.cost} onChange={(e) => setSvc({ ...svc, cost: Number(e.target.value) || 0 })} />
            </Field>
            <div className="flex items-end">
              <button type="submit" className={btnPrimary}>
                Add service event
              </button>
            </div>
          </form>
          <ul className="space-y-2 text-sm">
            {maintenance.map((m) => (
              <li key={m.id} className="rounded-xl border border-navy/10 px-3 py-2">
                <div className="flex justify-between gap-2">
                  <strong className="text-navy">{m.serviceDate}</strong>
                  <span>{formatMoney(m.cost, m.currency)}</span>
                </div>
                <p className="text-navy/70">{m.description}</p>
                <p className="text-xs text-navy/45">
                  {m.vendor} · {m.odometerKm.toLocaleString()} km
                </p>
              </li>
            ))}
            {!maintenance.length && <p className="text-sm text-navy/50">No maintenance events.</p>}
          </ul>
        </Panel>

        <Panel title="Booking history" subtitle="Phase C bookings for this vehicle">
          <ul className="space-y-2 text-sm">
            {bookings.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-navy/10 px-3 py-2">
                <div>
                  <p className="font-medium text-navy">{b.code}</p>
                  <p className="text-xs text-navy/50">
                    {customerName(b.customerId)} · {b.startDate} → {b.endDate}
                  </p>
                </div>
                <div className="text-right">
                  <StatusPill status={b.status} />
                  <p className="mt-1 text-xs font-semibold">{formatMoney(b.totalAmount, b.currency)}</p>
                </div>
              </li>
            ))}
            {!bookings.length && <p className="text-sm text-navy/50">No bookings yet.</p>}
          </ul>
        </Panel>
      </div>

      <Panel
        title="Vehicle expenses"
        subtitle="Attributed costs · includes Invoice Intelligence saves"
        action={
          <Link to="/car-rental-os/invoice-intelligence" className={btnGhost}>
            Invoice Intelligence
          </Link>
        }
      >
        <ul className="space-y-2 text-sm">
          {vehicleExpenses.slice(0, 12).map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-navy/10 px-3 py-2">
              <div>
                <p className="font-medium text-navy">
                  {e.category} · {e.vendor || "—"}
                </p>
                <p className="text-xs text-navy/50">
                  {e.incurredOn}
                  {e.invoiceNumber ? ` · ${e.invoiceNumber}` : ""}
                  {e.sourceExtractionId ? " · via extraction" : ""}
                </p>
                <p className="text-xs text-navy/45">{e.description || "—"}</p>
              </div>
              <p className="font-semibold text-navy">{formatMoney(e.amount, e.currency)}</p>
            </li>
          ))}
          {!vehicleExpenses.length && <p className="text-sm text-navy/50">No expenses for this vehicle.</p>}
        </ul>
      </Panel>
    </div>
  );
}
