import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Car,
  Wrench,
  Wallet,
  PieChart,
  FileText,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Contact,
  CalendarDays,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RePieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
  LineChart,
} from "recharts";
import {
  computeDashboardKpis,
  expenseBreakdownByCategory,
  fleetUtilisation,
  formatMoney,
  monthlyRevenueTrend,
  vehicleProfitabilityForPeriod,
} from "../calc";
import { useCarRentalStore } from "../hooks";
import {
  DemoModeBadge,
  DetailPopup,
  HoldBanner,
  InrFleetCaveatNote,
  KpiTile,
  MigrationWarningBanner,
  Panel,
  RevenueCaveatNote,
  StatusPill,
  btnGhost,
} from "../ui";

const TEAL = "#00D4AA";
const GOLD = "#C79A2B";
const PIE_COLORS = [TEAL, GOLD, "#3B82F6", "#F43F5E", "#94A3B8"];

type DetailState = {
  title: string;
  subtitle?: string;
  fields: { label: string; value: string }[];
  href?: string;
  hrefLabel?: string;
} | null;

export function CarRentalCommandCentrePage() {
  const { snap, store } = useCarRentalStore();
  const [detail, setDetail] = useState<DetailState>(null);
  const kpis = computeDashboardKpis(snap);
  const companyFleet = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned" && v.currency === "INR");
  const fleetIds = new Set(companyFleet.map((v) => v.id));
  const revenueTrend = monthlyRevenueTrend(snap.income, fleetIds, "INR", 6, kpis.period);
  const util = fleetUtilisation(companyFleet);
  const expensePie = expenseBreakdownByCategory(snap.expenses, fleetIds, kpis.period, "INR");
  const profitRows = vehicleProfitabilityForPeriod(
    companyFleet,
    snap.owners,
    snap.agreements,
    snap.income,
    snap.expenses,
    kpis.period,
  )
    .map((r) => ({
      ...r,
      contribution: r.income - r.expenses, // company-owned: ignore owner rent
    }))
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 6);

  const rentals = (snap.activeRentals ?? []).filter((r) => fleetIds.has(r.vehicleId));
  const receivables = (snap.receivables ?? []).filter((r) => fleetIds.has(r.vehicleId));
  const insuranceSoon = companyFleet
    .filter((v) => v.insuranceExpiry <= "2026-04-30")
    .slice(0, 5);
  const serviceDue = companyFleet
    .filter((v) => v.nextServiceDue && v.nextServiceDue <= "2026-04-15")
    .slice(0, 5);
  const vehicleLabel = (id: string) => {
    const v = snap.vehicles.find((x) => x.id === id);
    return v ? `${v.code} · ${v.registrationNumber}` : id;
  };

  return (
    <div className="space-y-6">
      <HoldBanner />
      <MigrationWarningBanner />

      <div className="overflow-hidden rounded-2xl border border-[#C79A2B]/25 bg-gradient-to-br from-[#0A1628] via-[#0B1D33] to-[#0A1628] p-6 text-white md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C79A2B]">
                Gnanova Pro · Car Rental OS
              </p>
              <DemoModeBadge />
            </div>
            <h2 className="mt-2 font-serif text-3xl leading-tight md:text-4xl">
              Executive fleet command
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Company-owned fleet performance for period <span className="text-[#00D4AA]">{kpis.period}</span>.
              KPIs are computed from isolated local demo records — not property Rental OS or production ledgers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btnGhost} border-white/20 bg-white/5 text-white hover:border-[#C79A2B]/50`} onClick={() => store.resetToSeed()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Reset demo data
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { label: "Company vehicles", value: String(kpis.totalVehicles), hint: "INR fleet" },
            { label: "On rent", value: String(kpis.rented), hint: `${kpis.available} available` },
            { label: "Active rentals", value: String(kpis.activeRentals), hint: `${kpis.pendingAgreements} pending` },
            { label: "Monthly revenue", value: formatMoney(kpis.monthlyRevenue, kpis.currency), hint: kpis.period },
            { label: "Contribution", value: formatMoney(kpis.estimatedContribution, kpis.currency), hint: "Revenue − opex" },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur">
              <p className="text-[10px] uppercase tracking-[0.16em] text-white/50">{s.label}</p>
              <p className="mt-1 font-serif text-2xl text-white">{s.value}</p>
              <p className="mt-1 text-[11px] text-[#00D4AA]/90">{s.hint}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white/75 [&_strong]:text-white [&_em]:text-[#00D4AA]">
          <RevenueCaveatNote period={kpis.period} />
          <InrFleetCaveatNote />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiTile label="Available" value={String(kpis.available)} accent="green" to="/car-rental-os/vehicles" />
        <KpiTile label="Maintenance" value={String(kpis.maintenance)} accent="gold" to="/car-rental-os/vehicles" />
        <KpiTile
          label="Customer receivables"
          value={formatMoney(kpis.receivablesOpen, kpis.currency)}
          sub={`Overdue ${formatMoney(kpis.receivablesOverdue, kpis.currency)}`}
          accent="red"
          to="/car-rental-os/finance"
        />
        <KpiTile
          label="Security deposits held"
          value={formatMoney(kpis.depositsHeld, kpis.currency)}
          sub="Refundable — not revenue"
          accent="blue"
          to="/car-rental-os/finance"
        />
        <KpiTile
          label="Operating expenses"
          value={formatMoney(kpis.operatingExpenses, kpis.currency)}
          accent="default"
          to="/car-rental-os/expenses"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Monthly rental revenue" subtitle="Company fleet · last 6 months" action={<Link className="text-sm font-medium text-[#C79A2B]" to="/car-rental-os/finance">Finance <ArrowRight className="inline h-3 w-3" /></Link>}>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#0A162812" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={56} />
                <Tooltip formatter={(v) => formatMoney(Number(v ?? 0), "INR")} />
                <Line type="monotone" dataKey="revenue" stroke={TEAL} strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Fleet utilisation" subtitle="Status mix · company INR fleet">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={util}>
                <CartesianGrid strokeDasharray="3 3" stroke="#0A162812" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
                <Tooltip />
                <Bar dataKey="count" fill={GOLD} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Expense categories" subtitle={`${kpis.period} · company fleet`} action={<Link className="text-sm font-medium text-[#C79A2B]" to="/car-rental-os/expenses">Expenses <ArrowRight className="inline h-3 w-3" /></Link>}>
          <div className="flex h-56 items-center gap-2">
            <div className="h-full w-1/2">
              <ResponsiveContainer width="100%" height="100%">
                <RePieChart>
                  <Pie data={expensePie} dataKey="amount" nameKey="category" innerRadius={45} outerRadius={70} paddingAngle={2}>
                    {expensePie.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatMoney(Number(v ?? 0), "INR")} />
                </RePieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-1/2 space-y-1.5 text-xs">
              {expensePie.slice(0, 5).map((e, i) => (
                <li key={e.category} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-navy/70">
                    <span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    {e.category}
                  </span>
                  <span className="font-medium text-navy">{formatMoney(e.amount, "INR")}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Vehicle contribution leaders" subtitle="Revenue − operating expenses (not accounting net profit)" action={<Link className="text-sm font-medium text-[#C79A2B]" to="/car-rental-os/profitability">Full report <ArrowRight className="inline h-3 w-3" /></Link>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.12em] text-navy/45">
                  <th className="py-2 pr-2 font-semibold">Vehicle</th>
                  <th className="py-2 pr-2 font-semibold">Revenue</th>
                  <th className="py-2 pr-2 font-semibold">Opex</th>
                  <th className="py-2 font-semibold">Contribution</th>
                </tr>
              </thead>
              <tbody>
                {profitRows.map((r) => (
                  <tr
                    key={r.vehicleId}
                    className="cursor-pointer border-b border-navy/5 transition hover:bg-[#F8F6F0]"
                    onClick={() =>
                      setDetail({
                        title: r.vehicleCode,
                        subtitle: r.registrationNumber,
                        fields: [
                          { label: "Period", value: kpis.period },
                          { label: "Revenue", value: formatMoney(r.income, "INR") },
                          { label: "Operating expenses", value: formatMoney(r.expenses, "INR") },
                          { label: "Contribution", value: formatMoney(r.contribution, "INR") },
                          { label: "Owner rent", value: formatMoney(r.ownerRent, "INR") },
                        ],
                        href: `/car-rental-os/vehicles/${r.vehicleId}`,
                        hrefLabel: "Open vehicle",
                      })
                    }
                  >
                    <td className="py-2.5 pr-2">
                      <div className="font-medium text-navy">{r.vehicleCode}</div>
                      <div className="text-xs text-navy/45">{r.registrationNumber}</div>
                    </td>
                    <td className="py-2.5 pr-2">{formatMoney(r.income, "INR")}</td>
                    <td className="py-2.5 pr-2">{formatMoney(r.expenses, "INR")}</td>
                    <td className={`py-2.5 font-semibold ${r.contribution >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {formatMoney(r.contribution, "INR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Recent rentals" subtitle="Active & pending agreement demos · click a row for details" action={<Link className="text-sm font-medium text-[#C79A2B]" to="/car-rental-os/vehicles">Fleet <ArrowRight className="inline h-3 w-3" /></Link>}>
          <ul className="space-y-2">
            {rentals.slice(0, 6).map((r) => (
              <li
                key={r.id}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-navy/10 px-3 py-2.5 transition hover:border-[#C79A2B]/40 hover:bg-[#F8F6F0]"
                onClick={() =>
                  setDetail({
                    title: r.customerName,
                    subtitle: vehicleLabel(r.vehicleId),
                    fields: [
                      { label: "Status", value: r.status },
                      { label: "Start", value: r.startDate },
                      { label: "End", value: r.endDate },
                      { label: "Monthly rate", value: formatMoney(r.monthlyRate, r.currency) },
                      { label: "Vehicle", value: vehicleLabel(r.vehicleId) },
                    ],
                    href: `/car-rental-os/vehicles/${r.vehicleId}`,
                    hrefLabel: "Open vehicle",
                  })
                }
              >
                <div>
                  <p className="font-medium text-navy">{r.customerName}</p>
                  <p className="text-xs text-navy/50">{vehicleLabel(r.vehicleId)} · {r.startDate} → {r.endDate}</p>
                </div>
                <div className="text-right">
                  <StatusPill status={r.status === "Active" ? "OnRent" : "Draft"} />
                  <p className="mt-1 text-xs font-semibold text-navy">{formatMoney(r.monthlyRate, r.currency)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Collections & receivables" subtitle="Open customer balances · click for details">
          <ul className="space-y-2">
            {receivables.slice(0, 5).map((r) => (
              <li
                key={r.id}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-navy/10 px-3 py-2 text-sm transition hover:border-[#C79A2B]/40 hover:bg-[#F8F6F0]"
                onClick={() =>
                  setDetail({
                    title: r.customerName,
                    subtitle: r.invoiceRef,
                    fields: [
                      { label: "Status", value: r.status },
                      { label: "Amount", value: formatMoney(r.amount, r.currency) },
                      { label: "Due date", value: r.dueDate },
                      { label: "Vehicle", value: vehicleLabel(r.vehicleId) },
                    ],
                    href: "/car-rental-os/accounts-receivable",
                    hrefLabel: "Open accounts receivable",
                  })
                }
              >
                <div>
                  <p className="font-medium text-navy">{r.customerName}</p>
                  <p className="text-xs text-navy/45">{r.invoiceRef} · due {r.dueDate}</p>
                </div>
                <div className="text-right">
                  <StatusPill status={r.status === "Overdue" ? "Payable" : "Active"} />
                  <p className="mt-1 font-semibold text-navy">{formatMoney(r.amount, r.currency)}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/car-rental-os/finance" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[#C79A2B]">
            Open finance overview <ArrowRight className="h-3 w-3" />
          </Link>
        </Panel>

        <Panel title="Insurance & RC watch" subtitle="Upcoming expiries · click for details">
          <ul className="space-y-2 text-sm">
            {insuranceSoon.map((v) => (
              <li
                key={v.id}
                className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3 py-2 transition hover:border-amber-300"
                onClick={() =>
                  setDetail({
                    title: v.registrationNumber,
                    subtitle: `${v.make} ${v.model}`,
                    fields: [
                      { label: "Code", value: v.code },
                      { label: "Status", value: v.status },
                      { label: "Insurance expiry", value: v.insuranceExpiry },
                      { label: "RC expiry", value: v.rcExpiry },
                      { label: "Odometer", value: `${v.odometerKm.toLocaleString("en-IN")} km` },
                    ],
                    href: `/car-rental-os/vehicles/${v.id}`,
                    hrefLabel: "Open vehicle",
                  })
                }
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-medium text-navy">{v.registrationNumber}</p>
                  <p className="text-xs text-navy/55">Insurance {v.insuranceExpiry} · RC {v.rcExpiry}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Maintenance alerts" subtitle="Service due / in workshop · click for details">
          <ul className="space-y-2 text-sm">
            {companyFleet
              .filter((v) => v.status === "Maintenance")
              .slice(0, 3)
              .map((v) => (
                <li
                  key={v.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-navy/10 px-3 py-2 transition hover:border-[#C79A2B]/40 hover:bg-[#F8F6F0]"
                  onClick={() =>
                    setDetail({
                      title: v.code,
                      subtitle: v.registrationNumber,
                      fields: [
                        { label: "Status", value: v.status },
                        { label: "Make / model", value: `${v.make} ${v.model}` },
                        { label: "Last service", value: v.lastServiceDate || "—" },
                        { label: "Next service due", value: v.nextServiceDue || "—" },
                        { label: "Odometer", value: `${v.odometerKm.toLocaleString("en-IN")} km` },
                      ],
                      href: `/car-rental-os/vehicles/${v.id}`,
                      hrefLabel: "Open vehicle",
                    })
                  }
                >
                  <span className="font-medium text-navy">{v.code}</span>
                  <StatusPill status="Maintenance" />
                </li>
              ))}
            {serviceDue.map((v) => (
              <li
                key={`svc-${v.id}`}
                className="cursor-pointer rounded-xl border border-navy/10 px-3 py-2 transition hover:border-[#C79A2B]/40 hover:bg-[#F8F6F0]"
                onClick={() =>
                  setDetail({
                    title: v.registrationNumber,
                    subtitle: "Service due",
                    fields: [
                      { label: "Code", value: v.code },
                      { label: "Next service due", value: v.nextServiceDue || "—" },
                      { label: "Last service", value: v.lastServiceDate || "—" },
                      { label: "Status", value: v.status },
                    ],
                    href: `/car-rental-os/vehicles/${v.id}`,
                    hrefLabel: "Open vehicle",
                  })
                }
              >
                <p className="font-medium text-navy">{v.registrationNumber}</p>
                <p className="text-xs text-navy/50">Next service {v.nextServiceDue}</p>
              </li>
            ))}
          </ul>
          <Link to="/car-rental-os/expenses" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[#C79A2B]">
            Expense register <ArrowRight className="h-3 w-3" />
          </Link>
        </Panel>
      </div>

      <Panel title="Quick navigation" subtitle="Primary demo paths · owner workflows under Legacy (M1)">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { to: "/car-rental-os/vehicles", label: "Fleet register", icon: Car },
            { to: "/car-rental-os/customers", label: "Customers", icon: Contact },
            { to: "/car-rental-os/bookings", label: "Bookings", icon: CalendarDays },
            { to: "/car-rental-os/expenses", label: "Expenses", icon: Wrench },
            { to: "/car-rental-os/invoice-intelligence", label: "Invoice Intelligence", icon: FileText },
            { to: "/car-rental-os/profitability", label: "Profitability", icon: PieChart },
            { to: "/car-rental-os/finance", label: "Finance", icon: Wallet },
            { to: "/car-rental-os/documents", label: "Documents", icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] px-3 py-3 text-sm font-medium text-navy transition hover:border-[#C79A2B]/50"
              >
                <Icon className="h-4 w-4 text-[#C79A2B]" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </Panel>

      <DetailPopup
        open={!!detail}
        title={detail?.title ?? ""}
        subtitle={detail?.subtitle}
        fields={detail?.fields ?? []}
        href={detail?.href}
        hrefLabel={detail?.hrefLabel}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}
