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
    status === "Active" ||
    status === "Available" ||
    status === "Paid" ||
    status === "FullyPaid" ||
    status === "Issued" ||
    status === "Approved"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : status === "OnRent" ||
          status === "Payable" ||
          status === "PartiallyPaid" ||
          status === "PendingReview" ||
          status === "DueToday" ||
          status === "NotDue"
        ? "bg-amber-50 text-amber-900 border-amber-200"
        : status === "Maintenance" || status === "Suspended" || status === "Draft" || status === "Cancelled"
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

/** Lightweight detail popup for dashboard row clicks. */
export function DetailPopup({
  open,
  title,
  subtitle,
  fields,
  href,
  hrefLabel = "Open full record",
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  fields: { label: string; value: string }[];
  href?: string;
  hrefLabel?: string;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-navy/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cro-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-navy/10 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C79A2B]">Details</p>
            <h2 id="cro-detail-title" className="mt-1 font-serif text-2xl text-navy">
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-sm text-navy/55">{subtitle}</p> : null}
          </div>
          <button type="button" className={btnGhost} onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.label} className="rounded-xl border border-navy/10 bg-[#F8F6F0] px-3 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-navy/45">{f.label}</dt>
              <dd className="mt-1 text-sm font-medium text-navy">{f.value}</dd>
            </div>
          ))}
        </dl>
        {href ? (
          <div className="mt-5 flex justify-end">
            <Link to={href} className={btnPrimary} onClick={onClose}>
              {hrefLabel}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function HoldBanner() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <strong className="font-semibold">Security hold:</strong> Car Rental OS uses isolated local demo
      storage only. No production DB migrations, auth/RLS changes, live OCR/email/WhatsApp/payments, or
      ledger postings into property AR/FIN.
    </div>
  );
}

export function DemoModeBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4AA]/40 bg-[#00D4AA]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0A1628]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#00D4AA]" />
      Demo workspace
    </span>
  );
}

/** Local snapshot upgrade caveat — Phase F snapshot is v7. */
export function MigrationWarningBanner() {
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
      <strong className="font-semibold">Local data upgrade:</strong> Current snapshot is{" "}
      <strong>v7</strong> (Phase F billing &amp; collections). Destructive upgrades from v1–v3 require
      explicit confirmation before customised local demo data under{" "}
      <code className="text-xs">car-rental-os:v1:{"{workspaceId}"}</code> is replaced. Cancel keeps
      your existing snapshot. v4/v5/v6 soft-migrate additively to v7 (March income preserved). Use{" "}
      <em>Reset demo data</em> only when you intend to wipe local edits. Property Rental OS storage is
      untouched.
    </div>
  );
}

/** Blocking pre-confirmation for destructive local snapshot reseeds (v1/v2/v3 → v4). */
export function MigrationConfirmDialog({
  fromVersion,
  onConfirm,
  onCancel,
}: {
  fromVersion: number | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const fromLabel = fromVersion == null ? "an unknown version" : `v${fromVersion}`;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-navy/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cro-migration-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-navy/10 bg-white p-5 shadow-xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C79A2B]">
          Local snapshot upgrade
        </p>
        <h2 id="cro-migration-title" className="mt-2 font-serif text-2xl text-navy">
          Replace customised demo data?
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-navy/70">
          A local Car Rental OS snapshot ({fromLabel}) was found for this workspace. Upgrading to{" "}
          <strong className="font-semibold text-navy">v7</strong> reseeds the demo (including Phase F
          billing/collections) and will{" "}
          <strong className="font-semibold text-navy">replace customised local demo data</strong> under{" "}
          <code className="text-xs">car-rental-os:v1:{"{workspaceId}"}</code>.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-navy/70">
          Choose <em>Cancel</em> to keep your existing snapshot unchanged. Property Rental OS storage
          is never touched.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onCancel}>
            Cancel — keep existing data
          </button>
          <button type="button" className={btnPrimary} onClick={onConfirm}>
            Upgrade and replace local data
          </button>
        </div>
      </div>
    </div>
  );
}

/** Phase B caveat B — revenue definition. */
export function RevenueCaveatNote({ period = "2026-03" }: { period?: string }) {
  return (
    <p className="text-xs leading-relaxed text-navy/55">
      <strong className="font-semibold text-navy/70">Revenue note:</strong> {period} monthly revenue is
      a <em>period income</em> total from local income records (active/reserved hires plus completed
      short-hire income). It is not simply the sum of active rental rates, and security deposits are
      excluded.
    </p>
  );
}

/** Phase B caveat C — INR India demo. */
export function InrFleetCaveatNote() {
  return (
    <p className="text-xs leading-relaxed text-navy/55">
      <strong className="font-semibold text-navy/70">Currency note:</strong> Executive KPIs use the
      company-owned <em>INR</em> India fleet only. Mixed-currency company fleets need currency-aware
      reporting before broader deployment.
    </p>
  );
}
