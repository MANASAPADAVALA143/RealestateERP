import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  bookingsForMonth,
  computeBookingPrice,
  DEMO_AS_OF_DATE,
  DEMO_BOOKING_MONTH,
  findOverlappingBookings,
} from "../booking";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { ELIGIBLE_BOOKING_STATUSES, hasBlockingAgreementForBooking } from "../rental-agreement";
import type { BookingStatus } from "../types";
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

export function BookingsPage() {
  const { snap, store } = useCarRentalStore();
  const [params] = useSearchParams();
  const customers = snap.customers ?? [];
  const bookings = snap.bookings ?? [];
  const rentalAgreements = snap.rentalAgreements ?? [];
  const companyVehicles = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned");

  const [view, setView] = useState<"list" | "calendar">("list");
  const [month, setMonth] = useState(DEMO_BOOKING_MONTH);
  const [open, setOpen] = useState(Boolean(params.get("customerId") || params.get("vehicleId")));
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerId: params.get("customerId") ?? customers[0]?.id ?? "",
    vehicleId: params.get("vehicleId") ?? companyVehicles.find((v) => v.status === "Available")?.id ?? companyVehicles[0]?.id ?? "",
    startDate: "2026-12-08",
    endDate: "2026-12-12",
    startTime: "09:00",
    endTime: "18:00",
    dailyRate: 1400,
    status: "Confirmed" as BookingStatus,
    notes: "",
    currency: "INR" as const,
  });

  const selectedVehicle = companyVehicles.find((v) => v.id === form.vehicleId);
  const preview = computeBookingPrice(form.dailyRate || selectedVehicle?.dailyRate || 1400, form.startDate, form.endDate);
  const liveConflicts = useMemo(
    () =>
      form.vehicleId && form.startDate && form.endDate
        ? findOverlappingBookings(bookings, form.vehicleId, form.startDate, form.endDate, editingId ?? undefined)
        : [],
    [bookings, form.vehicleId, form.startDate, form.endDate, editingId],
  );

  const [y, m] = month.split("-").map(Number);
  const monthBookings = bookingsForMonth(bookings, y, m);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;
  const vehicleLabel = (id: string) => {
    const v = snap.vehicles.find((x) => x.id === id);
    return v ? `${v.code}` : id;
  };

  const startEdit = (id: string) => {
    const b = bookings.find((x) => x.id === id);
    if (!b) return;
    setEditingId(id);
    setForm({
      customerId: b.customerId,
      vehicleId: b.vehicleId,
      startDate: b.startDate,
      endDate: b.endDate,
      startTime: b.startTime,
      endTime: b.endTime,
      dailyRate: b.dailyRate,
      status: b.status,
      notes: b.notes,
      currency: "INR",
    });
    setOpen(true);
    setError("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const result = store.upsertBooking({
      id: editingId ?? undefined,
      customerId: form.customerId,
      vehicleId: form.vehicleId,
      startDate: form.startDate,
      endDate: form.endDate,
      startTime: form.startTime,
      endTime: form.endTime,
      dailyRate: form.dailyRate || selectedVehicle?.dailyRate || 1400,
      currency: "INR",
      status: form.status,
      notes: form.notes,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    setEditingId(null);
  };

  const cancel = (id: string) => {
    const result = store.cancelBooking(id);
    if (!result.ok) setError(result.error);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />
      <Panel
        title="Bookings & availability"
        subtitle={`Demo day ${DEMO_AS_OF_DATE} · company-owned fleet · overlap validation enforced · no rental agreements / billing yet`}
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={() => setView(view === "list" ? "calendar" : "list")}>
              {view === "list" ? "Calendar view" : "List view"}
            </button>
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                setEditingId(null);
                setOpen((v) => !v);
                setError("");
              }}
            >
              {open ? "Close form" : "New booking"}
            </button>
          </div>
        }
      >
        {open && (
          <form onSubmit={submit} className="mb-6 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Customer">
              <select className={inputClass} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vehicle (company-owned)">
              <select
                className={inputClass}
                value={form.vehicleId}
                onChange={(e) => {
                  const v = companyVehicles.find((x) => x.id === e.target.value);
                  setForm({ ...form, vehicleId: e.target.value, dailyRate: v?.dailyRate ?? form.dailyRate });
                }}
                required
              >
                {companyVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} · {v.registrationNumber} ({v.status})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BookingStatus })}>
                {["Draft", "Confirmed", "Reserved", "Active", "Completed", "Cancelled"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Start date">
              <input className={inputClass} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
            </Field>
            <Field label="End date">
              <input className={inputClass} type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
            </Field>
            <Field label="Daily rate (INR)">
              <input className={inputClass} type="number" value={form.dailyRate} onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Start time">
              <input className={inputClass} type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </Field>
            <Field label="End time">
              <input className={inputClass} type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </Field>
            <Field label="Notes">
              <input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <div className="md:col-span-3 rounded-xl border border-navy/10 bg-white px-3 py-2 text-sm text-navy/75">
              Duration <strong>{preview.days}</strong> day(s) · Estimated total{" "}
              <strong>{formatMoney(preview.total, "INR")}</strong>
              {liveConflicts.length > 0 && (
                <p className="mt-1 text-red-700">
                  Conflict with {liveConflicts.map((c) => c.code).join(", ")}
                </p>
              )}
            </div>
            {error && <p className="md:col-span-3 text-sm text-red-700">{error}</p>}
            <div className="md:col-span-3 flex gap-2">
              <button type="submit" className={btnPrimary} disabled={liveConflicts.length > 0 && form.status !== "Cancelled" && form.status !== "Draft"}>
                {editingId ? "Update booking" : "Create booking"}
              </button>
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {view === "calendar" ? (
          <div>
            <div className="mb-3 flex items-center gap-3">
              <Field label="Month">
                <input className={inputClass} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
              </Field>
              <p className="mt-5 text-sm text-navy/55">{monthBookings.length} booking(s) intersecting this month</p>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-1 font-semibold uppercase tracking-[0.12em] text-navy/45">
                  {d}
                </div>
              ))}
              {Array.from({ length: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const date = `${month}-${String(day).padStart(2, "0")}`;
                const dayBookings = monthBookings.filter((b) => b.startDate <= date && b.endDate >= date);
                return (
                  <div key={date} className="min-h-[72px] rounded-lg border border-navy/10 bg-white p-1 text-left">
                    <div className="text-[11px] font-semibold text-navy/60">{day}</div>
                    {dayBookings.slice(0, 3).map((b) => (
                      <div key={b.id} className="mt-0.5 truncate rounded bg-[#0A1628]/90 px-1 py-0.5 text-[10px] text-white" title={`${b.code} ${customerName(b.customerId)}`}>
                        {vehicleLabel(b.vehicleId)}
                      </div>
                    ))}
                    {dayBookings.length > 3 && <div className="text-[10px] text-navy/45">+{dayBookings.length - 3}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                  <th className="py-2 pr-3 font-semibold">Code</th>
                  <th className="py-2 pr-3 font-semibold">Customer</th>
                  <th className="py-2 pr-3 font-semibold">Vehicle</th>
                  <th className="py-2 pr-3 font-semibold">Dates</th>
                  <th className="py-2 pr-3 font-semibold">Total</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {[...bookings]
                  .sort((a, b) => b.startDate.localeCompare(a.startDate))
                  .map((b) => (
                    <tr key={b.id} className="border-b border-navy/5">
                      <td className="py-3 pr-3 font-medium text-navy">{b.code}</td>
                      <td className="py-3 pr-3">
                        <Link className="text-[#C79A2B]" to={`/car-rental-os/customers/${b.customerId}`}>
                          {customerName(b.customerId)}
                        </Link>
                      </td>
                      <td className="py-3 pr-3">
                        <Link className="text-[#C79A2B]" to={`/car-rental-os/vehicles/${b.vehicleId}`}>
                          {vehicleLabel(b.vehicleId)}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 text-navy/70">
                        {b.startDate} → {b.endDate}
                        <div className="text-xs text-navy/45">
                          {b.days}d · {b.startTime}–{b.endTime}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-medium">{formatMoney(b.totalAmount, b.currency)}</td>
                      <td className="py-3 pr-3">
                        <StatusPill status={b.status} />
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={btnGhost} onClick={() => startEdit(b.id)}>
                            Edit
                          </button>
                          {ELIGIBLE_BOOKING_STATUSES.includes(b.status) &&
                            !hasBlockingAgreementForBooking(rentalAgreements, b.id) && (
                              <Link
                                className={btnGhost}
                                to={`/car-rental-os/rental-agreements?bookingId=${b.id}`}
                              >
                                Generate agreement
                              </Link>
                            )}
                          {b.status !== "Cancelled" && (
                            <button type="button" className={btnGhost} onClick={() => cancel(b.id)}>
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
