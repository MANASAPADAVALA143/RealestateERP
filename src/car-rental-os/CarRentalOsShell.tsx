import { useEffect, useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Car,
  Users,
  FileText,
  Wallet,
  PieChart,
  ScanLine,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Landmark,
  Wrench,
  CalendarDays,
  Contact,
  Receipt,
  HandCoins,
  Bell,
  ScrollText,
  Bot,
  CircleDollarSign,
} from "lucide-react";
import { useCarRentalStore } from "./hooks";
import { MigrationConfirmDialog } from "./ui";

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  tag?: "new";
}

interface NavGroup {
  label: string;
  icon: ComponentType<{ className?: string }>;
  items: NavItem[];
}

const BASE = "/car-rental-os";

const navGroups: NavGroup[] = [
  {
    label: "Command",
    icon: LayoutDashboard,
    items: [{ to: BASE, label: "Executive Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Fleet Operations",
    icon: Car,
    items: [
      { to: `${BASE}/vehicles`, label: "Fleet Register", icon: Car },
      { to: `${BASE}/customers`, label: "Customers", icon: Contact },
      { to: `${BASE}/bookings`, label: "Bookings", icon: CalendarDays },
      { to: `${BASE}/rental-agreements`, label: "Rental Agreements", icon: FileText, tag: "new" },
    ],
  },
  {
    label: "Finance",
    icon: Landmark,
    items: [
      { to: `${BASE}/finance`, label: "Finance Overview", icon: Landmark },
      { to: `${BASE}/profitability`, label: "Vehicle Profitability", icon: PieChart },
      { to: `${BASE}/expenses`, label: "Vehicle Expenses", icon: Wrench },
      { to: `${BASE}/rental-billing`, label: "Rental Billing", icon: Receipt, tag: "new" },
      { to: `${BASE}/accounts-receivable`, label: "Accounts Receivable", icon: CircleDollarSign, tag: "new" },
      { to: `${BASE}/collections`, label: "Collections", icon: HandCoins, tag: "new" },
      { to: `${BASE}/customer-statements`, label: "Customer Statements", icon: ScrollText, tag: "new" },
      { to: `${BASE}/notifications`, label: "Notifications", icon: Bell, tag: "new" },
      { to: `${BASE}/receivables-agent`, label: "Collections Agent", icon: Bot, tag: "new" },
      { to: `${BASE}/invoice-intelligence`, label: "Invoice Intelligence", icon: ScanLine, tag: "new" },
    ],
  },
  {
    label: "Documents",
    icon: ScanLine,
    items: [
      { to: `${BASE}/documents`, label: "Document Centre", icon: ScanLine },
      { to: `${BASE}/invoice-intelligence`, label: "Invoice Intelligence", icon: ScanLine, tag: "new" },
    ],
  },
  {
    label: "Legacy (M1)",
    icon: Users,
    items: [
      { to: `${BASE}/owners`, label: "Vehicle Owners", icon: Users },
      { to: `${BASE}/agreements`, label: "Owner Rent Agreements", icon: FileText },
      { to: `${BASE}/settlements`, label: "Owner Settlements", icon: Wallet },
    ],
  },
];

function resolveTitle(pathname: string): { title: string; section: string } {
  const map: Record<string, { title: string; section: string }> = {
    [BASE]: { title: "Executive Dashboard", section: "Command" },
    [`${BASE}/owners`]: { title: "Vehicle Owners", section: "Legacy (M1)" },
    [`${BASE}/vehicles`]: { title: "Fleet Register", section: "Fleet Operations" },
    [`${BASE}/customers`]: { title: "Customers", section: "Fleet Operations" },
    [`${BASE}/bookings`]: { title: "Bookings", section: "Fleet Operations" },
    [`${BASE}/rental-agreements`]: { title: "Customer Rental Agreements", section: "Fleet Operations" },
    [`${BASE}/agreements`]: { title: "Owner Rent Agreements", section: "Legacy (M1)" },
    [`${BASE}/settlements`]: { title: "Owner Settlements", section: "Legacy (M1)" },
    [`${BASE}/profitability`]: { title: "Vehicle Profitability", section: "Finance" },
    [`${BASE}/expenses`]: { title: "Vehicle Expenses", section: "Finance" },
    [`${BASE}/finance`]: { title: "Finance Overview", section: "Finance" },
    [`${BASE}/rental-billing`]: { title: "Rental Billing", section: "Finance" },
    [`${BASE}/accounts-receivable`]: { title: "Accounts Receivable", section: "Finance" },
    [`${BASE}/collections`]: { title: "Collections", section: "Finance" },
    [`${BASE}/customer-statements`]: { title: "Customer Statements", section: "Finance" },
    [`${BASE}/notifications`]: { title: "Notifications", section: "Finance" },
    [`${BASE}/receivables-agent`]: { title: "Collections Agent", section: "Finance" },
    [`${BASE}/documents`]: { title: "Document Centre", section: "Documents" },
    [`${BASE}/invoice-intelligence`]: { title: "Invoice Intelligence", section: "Finance" },
  };
  return map[pathname] ?? { title: "Car Rental OS", section: "Gnanova Pro" };
}

export function CarRentalOsShell() {
  const location = useLocation();
  const { store } = useCarRentalStore();
  const [pendingUpgrade, setPendingUpgrade] = useState(() => store.getPendingUpgrade());
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    new Set(["Command", "Fleet Operations", "Finance"]),
  );
  const { title, section } = resolveTitle(
    location.pathname.startsWith(`${BASE}/vehicles/`)
      ? `${BASE}/vehicles`
      : location.pathname.startsWith(`${BASE}/customers/`)
        ? `${BASE}/customers`
        : location.pathname.startsWith(`${BASE}/rental-agreements/`)
          ? `${BASE}/rental-agreements`
          : location.pathname.startsWith(`${BASE}/rental-billing/`)
            ? `${BASE}/rental-billing`
            : location.pathname,
  );

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
    document.title = `${title} · Car Rental OS`;
  }, [location.pathname, title]);

  useEffect(() => {
    for (const group of navGroups) {
      if (
        group.items.some(
          (item) => location.pathname === item.to || location.pathname.startsWith(item.to + "/"),
        )
      ) {
        setExpandedGroups((prev) => new Set([...prev, group.label]));
      }
    }
  }, [location.pathname]);

  const toggleGroup = (label: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const toggle = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setCollapsed((v) => !v);
    else setOpen((v) => !v);
  };

  return (
    <div className="min-h-screen bg-[#F8F6F0]">
      {pendingUpgrade && (
        <MigrationConfirmDialog
          fromVersion={pendingUpgrade.fromVersion}
          onConfirm={() => {
            store.confirmPendingUpgrade();
            setPendingUpgrade(null);
          }}
          onCancel={() => {
            store.cancelPendingUpgrade();
            setPendingUpgrade(null);
          }}
        />
      )}
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-navy/60 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen flex-col bg-[#0A1628] text-white transition-all duration-300
          ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0
          ${collapsed ? "lg:w-[4.75rem]" : "w-72"}`}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
          <Link to={BASE} className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C79A2B] text-[#0A1628]">
              <Car className="h-5 w-5" />
            </span>
            <div className={collapsed ? "lg:hidden" : ""}>
              <p className="font-serif text-base leading-tight text-white">Gnanova Pro</p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#C79A2B]">Car Rental OS</p>
            </div>
          </Link>
          <button
            type="button"
            className="ml-auto rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={`border-b border-white/10 px-3 py-2 ${collapsed ? "lg:px-2" : ""}`}>
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <ChevronRight className="h-3 w-3 shrink-0 rotate-180" />
            <span className={collapsed ? "lg:hidden" : ""}>Back to Group CFO</span>
          </Link>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {navGroups.map((group) => {
            const GroupIcon = group.icon;
            const isExpanded = expandedGroups.has(group.label);
            const hasActive = group.items.some(
              (item) => location.pathname === item.to || location.pathname.startsWith(item.to + "/"),
            );

            if (collapsed) {
              return (
                <div key={group.label} className="hidden lg:block">
                  {group.items.slice(0, 1).map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === BASE}
                        title={item.label}
                        className={({ isActive }) =>
                          `flex items-center justify-center rounded-xl p-2.5 transition ${
                            isActive
                              ? "bg-[#C79A2B] text-[#0A1628]"
                              : "text-white/60 hover:bg-white/10 hover:text-white"
                          }`
                        }
                      >
                        <Icon className="h-5 w-5" />
                      </NavLink>
                    );
                  })}
                </div>
              );
            }

            return (
              <div key={group.label}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold uppercase tracking-[0.14em] transition
                    ${hasActive ? "text-[#C79A2B]" : "text-white/40 hover:text-white/70"}`}
                >
                  <GroupIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">{group.label}</span>
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform ${isExpanded ? "" : "-rotate-90"}`}
                  />
                </button>
                {isExpanded && (
                  <div className="ml-2 mt-0.5 space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === BASE}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition
                            ${isActive ? "bg-[#C79A2B] font-semibold text-[#0A1628]" : "text-white/65 hover:bg-white/10 hover:text-white"}`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {item.tag === "new" && (
                            <span className="rounded-full bg-[#C79A2B] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#0A1628]">
                              New
                            </span>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className={`border-t border-white/10 px-4 py-3 ${collapsed ? "lg:hidden" : ""}`}>
          <p className="text-[11px] text-white/40">Gnanova Pro AI Technologies</p>
          <p className="mt-0.5 text-[11px] text-[#C79A2B]/80">Car Rental OS · Company fleet demo</p>
        </div>
      </aside>

      <div className={`transition-[padding] duration-300 ${collapsed ? "lg:pl-[4.75rem]" : "lg:pl-72"}`}>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-navy/10 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle navigation"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-navy/10 bg-white text-navy shadow-sm hover:border-[#C79A2B]/50"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C79A2B]">
              {section}
            </p>
            <h1 className="truncate font-serif text-xl text-navy md:text-2xl">{title}</h1>
          </div>
          <span className="hidden items-center gap-2 sm:flex">
            <span className="rounded-full border border-[#00D4AA]/35 bg-[#00D4AA]/10 px-3 py-1.5 text-xs font-medium text-navy">
              Demo · Company-owned fleet
            </span>
            <span className="rounded-full border border-[#C79A2B]/30 bg-[#C79A2B]/5 px-3 py-1.5 text-xs font-medium text-navy">
              Isolated · Not property Rental OS
            </span>
          </span>
        </header>

        <main className="px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-[1440px] space-y-6">
            <Outlet />
            <p className="pt-2 text-center text-[11px] tracking-wide text-navy/40">
              Gnanova Pro · Car Rental OS · Company-owned fleet demonstration · Local demo data
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
