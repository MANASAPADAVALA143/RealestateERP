import { Link } from "react-router-dom";
import { Car, FileText, Users, Wallet, PieChart, ArrowRight } from "lucide-react";
import { formatMoney, sumSettlementsPayable, vehicleProfitabilityForPeriod, currentPeriod } from "../calc";
import { useCarRentalStore } from "../hooks";
import { HoldBanner, KpiTile, Panel } from "../ui";

export function CarRentalCommandCentrePage() {
  const { snap, store } = useCarRentalStore();
  const period = currentPeriod();
  const activeOwners = snap.owners.filter((o) => o.status === "Active").length;
  const fleet = snap.vehicles.length;
  const onRent = snap.vehicles.filter((v) => v.status === "OnRent").length;
  const activeAgreements = snap.agreements.filter((a) => a.status === "Active").length;
  const payable = sumSettlementsPayable(snap.settlements);
  const pnl = vehicleProfitabilityForPeriod(
    snap.vehicles,
    snap.owners,
    snap.agreements,
    snap.income,
    snap.expenses,
    period,
  );
  const inrProfit = pnl.filter((r) => r.currency === "INR").reduce((s, r) => s + r.profit, 0);

  return (
    <div className="space-y-6">
      <HoldBanner />

      <div className="rounded-2xl border border-[#C79A2B]/20 bg-gradient-to-br from-[#0A1628] to-[#0B1D33] p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C79A2B]">
              Gnanova Pro · Enterprise Rental Management
            </p>
            <h2 className="mt-1 font-serif text-3xl leading-tight">Car Rental OS</h2>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Fixed monthly owner rent milestone — owners, fleet, settlements and vehicle
              profitability. Revenue sharing is out of scope for this release.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#C79A2B]/40 bg-[#C79A2B]/10 px-3 py-1.5 text-xs font-medium text-[#C79A2B]">
              Period {period}
            </span>
            <button
              type="button"
              className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
              onClick={() => store.resetToSeed()}
            >
              Reset demo data
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiTile label="Active owners" value={String(activeOwners)} accent="gold" to="/car-rental-os/owners" />
        <KpiTile label="Fleet vehicles" value={String(fleet)} sub={`${onRent} on rent`} accent="blue" to="/car-rental-os/vehicles" />
        <KpiTile label="Active rent agreements" value={String(activeAgreements)} accent="default" to="/car-rental-os/agreements" />
        <KpiTile
          label="Owner payables open"
          value={formatMoney(payable, "INR")}
          sub="Open settlements (demo; multi-currency listed in Settlements)"
          accent="red"
          to="/car-rental-os/settlements"
        />
        <KpiTile
          label="INR fleet profit (MTD)"
          value={formatMoney(inrProfit, "INR")}
          sub="Income − fixed owner rent − expenses"
          accent="green"
          to="/car-rental-os/profitability"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Lifecycle focus (M1)" subtitle="Fixed owner rent path — not property Rental OS">
          <ul className="space-y-3 text-sm text-navy/80">
            {[
              ["Onboard third-party owners", "/car-rental-os/owners"],
              ["Register fleet vehicles", "/car-rental-os/vehicles"],
              ["Capture fixed monthly rent agreements", "/car-rental-os/agreements"],
              ["Generate owner payables", "/car-rental-os/settlements"],
              ["Track vehicle income, expenses & profit", "/car-rental-os/profitability"],
            ].map(([label, to]) => (
              <li key={to}>
                <Link to={to} className="flex items-center gap-2 font-medium text-navy hover:text-[#C79A2B]">
                  <ArrowRight className="h-4 w-4 text-[#C79A2B]" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Quick navigation" subtitle="Isolated /car-rental-os/* routes">
          <div className="grid grid-cols-2 gap-3">
            {[
              { to: "/car-rental-os/owners", label: "Owners", icon: Users },
              { to: "/car-rental-os/vehicles", label: "Fleet", icon: Car },
              { to: "/car-rental-os/agreements", label: "Agreements", icon: FileText },
              { to: "/car-rental-os/settlements", label: "Settlements", icon: Wallet },
              { to: "/car-rental-os/profitability", label: "Profitability", icon: PieChart },
              { to: "/car-rental-os/finance", label: "Finance", icon: Wallet },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-3 rounded-xl border border-navy/10 bg-[#F8F6F0] px-3 py-3 text-sm font-medium text-navy hover:border-[#C79A2B]/40"
                >
                  <Icon className="h-4 w-4 text-[#C79A2B]" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
