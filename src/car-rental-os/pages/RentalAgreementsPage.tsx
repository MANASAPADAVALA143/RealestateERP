import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { ELIGIBLE_BOOKING_STATUSES, hasBlockingAgreementForBooking } from "../rental-agreement";
import type { CustomerRentalAgreementStatus } from "../types";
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

const STATUSES: Array<CustomerRentalAgreementStatus | "All"> = [
  "All",
  "Draft",
  "PendingApproval",
  "Approved",
  "Active",
  "Completed",
  "Cancelled",
  "Expired",
  "Rejected",
];

export function RentalAgreementsPage() {
  const { snap, store } = useCarRentalStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const agreements = snap.rentalAgreements ?? [];
  const bookings = snap.bookings ?? [];
  const customers = snap.customers ?? [];
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("All");
  const [customerId, setCustomerId] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [createOpen, setCreateOpen] = useState(Boolean(params.get("bookingId")));
  const [bookingId, setBookingId] = useState(params.get("bookingId") ?? "");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  useEffect(() => {
    const fromQuery = params.get("bookingId");
    if (fromQuery) {
      setBookingId(fromQuery);
      setCreateOpen(true);
    }
  }, [params]);

  const counts = useMemo(() => {
    const base = {
      active: 0,
      pending: 0,
      draft: 0,
      completed: 0,
      cancelled: 0,
      rejected: 0,
      expired: 0,
      upcomingExpiry: 0,
    };
    for (const a of agreements) {
      if (a.status === "Active") base.active++;
      if (a.status === "PendingApproval") base.pending++;
      if (a.status === "Draft") base.draft++;
      if (a.status === "Completed") base.completed++;
      if (a.status === "Cancelled") base.cancelled++;
      if (a.status === "Rejected") base.rejected++;
      if (a.status === "Expired") base.expired++;
      if ((a.status === "Active" || a.status === "Approved") && a.endDate >= "2026-12-04" && a.endDate <= "2026-12-31") {
        base.upcomingExpiry++;
      }
    }
    return base;
  }, [agreements]);

  const eligibleBookings = bookings.filter(
    (b) =>
      ELIGIBLE_BOOKING_STATUSES.includes(b.status) &&
      !hasBlockingAgreementForBooking(agreements, b.id),
  );

  const filtered = agreements.filter((a) => {
    if (status !== "All" && a.status !== status) return false;
    if (customerId !== "all" && a.customerId !== customerId) return false;
    if (fromDate && a.endDate < fromDate) return false;
    if (toDate && a.startDate > toDate) return false;
    if (q) {
      const customer = customers.find((c) => c.id === a.customerId)?.name ?? "";
      const booking = bookings.find((b) => b.id === a.bookingId)?.code ?? "";
      const hay = `${a.agreementNumber} ${customer} ${a.vehicleSnapshotRegistration} ${booking}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const create = () => {
    setError("");
    setOkMsg("");
    if (!bookingId) {
      setError("Select an eligible booking.");
      return;
    }
    const result = store.createRentalAgreementFromBooking(bookingId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg(`Created ${result.agreement.agreementNumber}`);
    setCreateOpen(false);
    navigate(`/car-rental-os/rental-agreements/${result.agreement.id}`);
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Active", counts.active, "green"],
          ["Pending approval", counts.pending, "gold"],
          ["Draft", counts.draft, "blue"],
          ["Upcoming expiry (Dec)", counts.upcomingExpiry, "default"],
          ["Completed", counts.completed, "default"],
          ["Cancelled", counts.cancelled, "default"],
          ["Rejected", counts.rejected, "red"],
          ["Expired", counts.expired, "default"],
        ].map(([label, value, accent]) => (
          <div
            key={String(label)}
            className={`rounded-2xl border border-navy/10 border-t-4 bg-white p-4 shadow-sm ${
              accent === "green"
                ? "border-t-emerald-500"
                : accent === "gold"
                  ? "border-t-[#C79A2B]"
                  : accent === "blue"
                    ? "border-t-blue-500"
                    : accent === "red"
                      ? "border-t-red-500"
                      : "border-t-navy"
            }`}
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-navy/50">{label}</p>
            <p className="mt-2 font-serif text-2xl text-navy">{value}</p>
          </div>
        ))}
      </div>

      <Panel
        title="Customer rental agreements"
        subtitle="Generate contracts from eligible bookings · demo approval · printable preview · no billing postings"
        action={
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              setCreateOpen((v) => !v);
              setError("");
              setBookingId(eligibleBookings[0]?.id ?? "");
            }}
          >
            {createOpen ? "Close" : "Create agreement"}
          </button>
        }
      >
        {okMsg && <p className="mb-3 text-sm text-emerald-700">{okMsg}</p>}
        {error && <p className="mb-3 text-sm text-red-700">{error}</p>}

        {createOpen && (
          <div className="mb-5 grid gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] p-4 md:grid-cols-3">
            <Field label="Eligible booking">
              <select className={inputClass} value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
                {eligibleBookings.length === 0 && <option value="">No eligible bookings</option>}
                {eligibleBookings.map((b) => {
                  const c = customers.find((x) => x.id === b.customerId);
                  const v = snap.vehicles.find((x) => x.id === b.vehicleId);
                  return (
                    <option key={b.id} value={b.id}>
                      {b.code} · {c?.name} · {v?.registrationNumber} · {b.status}
                    </option>
                  );
                })}
              </select>
            </Field>
            <div className="flex items-end gap-2 md:col-span-2">
              <button type="button" className={btnPrimary} onClick={create} disabled={!bookingId}>
                Generate from booking
              </button>
              <button type="button" className={btnGhost} onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="mb-4 grid gap-3 md:grid-cols-5">
          <Field label="Search">
            <input className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Agreement, customer, reg…" />
          </Field>
          <Field label="Status">
            <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Customer">
            <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="all">All customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From">
            <input className={inputClass} type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="To">
            <input className={inputClass} type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-navy/15 bg-[#F8F6F0] px-4 py-8 text-center text-sm text-navy/55">
            No agreements match the current filters. Create one from an eligible confirmed, reserved or active booking.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-navy/10 text-left text-[10px] uppercase tracking-[0.14em] text-navy/45">
                  <th className="px-2 py-2">Agreement</th>
                  <th className="px-2 py-2">Customer</th>
                  <th className="px-2 py-2">Vehicle</th>
                  <th className="px-2 py-2">Booking</th>
                  <th className="px-2 py-2">Period</th>
                  <th className="px-2 py-2">Amount</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Approval</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const customer = customers.find((c) => c.id === a.customerId);
                  const booking = bookings.find((b) => b.id === a.bookingId);
                  return (
                    <tr key={a.id} className="border-b border-navy/5">
                      <td className="px-2 py-3 font-semibold text-[#C79A2B]">{a.agreementNumber}</td>
                      <td className="px-2 py-3">{customer?.name ?? a.customerSnapshotName}</td>
                      <td className="px-2 py-3">{a.vehicleSnapshotRegistration}</td>
                      <td className="px-2 py-3">{booking?.code ?? a.bookingId}</td>
                      <td className="px-2 py-3">
                        {a.startDate} → {a.endDate}
                      </td>
                      <td className="px-2 py-3">{formatMoney(a.totalRentalAmount, a.currency)}</td>
                      <td className="px-2 py-3">
                        <StatusPill status={a.status} />
                      </td>
                      <td className="px-2 py-3">
                        <StatusPill status={a.approvalStatus} />
                      </td>
                      <td className="px-2 py-3 text-right">
                        <Link className="text-sm font-semibold text-[#C79A2B]" to={`/car-rental-os/rental-agreements/${a.id}`}>
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
