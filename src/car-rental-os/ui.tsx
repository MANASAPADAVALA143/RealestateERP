import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export function KpiTile({
  label,
  value,
  sub,
  accent = "default",
  to,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: "gold" | "green" | "red" | "blue" | "default";
  to?: string;
}) {
  const borders: Record<string, string> = {
    gold: "border-t-[#C79A2B]",
    green: "border-t-emerald-500",
    red: "border-t-red-500",
    blue: "border-t-blue-500",
    default: "border-t-navy",
  };
  const content = (
    <div className={`rounded-2xl border border-navy/10 border-t-4 ${borders[accent]} bg-white p-4 shadow-sm`}>
      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-navy/50">{label}</p>
      <p className="mt-2 font-serif text-[1.55rem] leading-none text-navy">{value}</p>
      {sub && <p className="mt-3 text-xs leading-relaxed text-navy/60">{sub}</p>}
      {to && (
        <div className="mt-3 flex items-center gap-1 text-xs font-medium text-[#C79A2B]">
          View <ChevronRight className="h-3 w-3" />
        </div>
      )}
    </div>
  );
  return to ? <Link to={to}>{content}</Link> : content;
}

export function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-navy/10 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-navy/5 px-5 py-4">
        <div>
          <h2 className="font-serif text-xl text-navy">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-navy/60">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "Active" || status === "Available" || status === "Paid"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : status === "OnRent" || status === "Payable"
        ? "bg-amber-50 text-amber-900 border-amber-200"
        : status === "Maintenance" || status === "Suspended" || status === "Draft"
          ? "bg-slate-100 text-slate-700 border-slate-200"
          : "bg-red-50 text-red-800 border-red-200";
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>
      {status}
    </span>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/50">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  "h-10 w-full rounded-xl border border-navy/15 bg-white px-3 text-sm text-navy outline-none focus:border-[#C79A2B]";

export const btnPrimary =
  "inline-flex items-center justify-center rounded-xl bg-[#0A1628] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15253d]";

export const btnGhost =
  "inline-flex items-center justify-center rounded-xl border border-navy/15 bg-white px-4 py-2 text-sm font-medium text-navy hover:border-[#C79A2B]/50";

export function HoldBanner() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <strong className="font-semibold">Security hold:</strong> Car Rental OS M1 uses local demo storage
      only. No production DB migrations, auth/RLS changes, live OCR/email/WhatsApp/payments, or ledger
      postings into property AR/FIN.
    </div>
  );
}
