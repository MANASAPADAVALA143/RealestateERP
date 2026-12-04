import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { formatMoney } from "../calc";
import { useCarRentalStore } from "../hooks";
import { canApproveOrReject, canEditAgreement, canSubmitForApproval, DEMO_LEGAL_DISCLAIMER } from "../rental-agreement";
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
import { AgreementDocument } from "./AgreementDocument";

function emptyForm() {
  return {
    mileageAllowance: "",
    fuelPolicy: "",
    depositTerms: "",
    lateReturnTerms: "",
    damageTerms: "",
    insuranceTerms: "",
    cancellationTerms: "",
    additionalTerms: "",
    companyLegalName: "",
    companyAddress: "",
    companyPhone: "",
    companyEmail: "",
    customerSnapshotName: "",
    customerSnapshotPhone: "",
    customerSnapshotEmail: "",
    customerSnapshotAddress: "",
    rentalRate: 0,
    totalRentalAmount: 0,
  };
}

export function RentalAgreementDetailPage() {
  const { agreementId = "" } = useParams();
  const { snap, store } = useCarRentalStore();
  const navigate = useNavigate();
  const agreement = (snap.rentalAgreements ?? []).find((a) => a.id === agreementId);
  const booking = snap.bookings?.find((b) => b.id === agreement?.bookingId);
  const [tab, setTab] = useState<"editor" | "preview" | "approval" | "history">("editor");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [approverName, setApproverName] = useState("Ananya Fleet Ops");
  const [comments, setComments] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [form, setForm] = useState(emptyForm);

  const editable = agreement ? canEditAgreement(agreement.status) : false;

  useEffect(() => {
    if (!agreement) return;
    setForm({
      mileageAllowance: agreement.mileageAllowance,
      fuelPolicy: agreement.fuelPolicy,
      depositTerms: agreement.depositTerms,
      lateReturnTerms: agreement.lateReturnTerms,
      damageTerms: agreement.damageTerms,
      insuranceTerms: agreement.insuranceTerms,
      cancellationTerms: agreement.cancellationTerms,
      additionalTerms: agreement.additionalTerms,
      companyLegalName: agreement.companyLegalName,
      companyAddress: agreement.companyAddress,
      companyPhone: agreement.companyPhone,
      companyEmail: agreement.companyEmail,
      customerSnapshotName: agreement.customerSnapshotName,
      customerSnapshotPhone: agreement.customerSnapshotPhone,
      customerSnapshotEmail: agreement.customerSnapshotEmail,
      customerSnapshotAddress: agreement.customerSnapshotAddress,
      rentalRate: agreement.rentalRate,
      totalRentalAmount: agreement.totalRentalAmount,
    });
  }, [agreement]);

  if (!agreement) {
    return (
      <div className="space-y-4">
        <HoldBanner />
        <Panel title="Agreement not found" subtitle="The requested rental agreement is not in this workspace snapshot.">
          <Link className="text-[#C79A2B]" to="/car-rental-os/rental-agreements">
            Back to register
          </Link>
        </Panel>
      </div>
    );
  }

  const set = (key: keyof typeof form, value: string | number) => setForm((f) => ({ ...f, [key]: value }));

  const saveDraft = () => {
    setError("");
    setOkMsg("");
    const result = store.upsertRentalAgreement({
      id: agreement.id,
      bookingId: agreement.bookingId,
      customerId: agreement.customerId,
      vehicleId: agreement.vehicleId,
      startDate: agreement.startDate,
      endDate: agreement.endDate,
      rentalDurationDays: agreement.rentalDurationDays,
      currency: agreement.currency,
      vehicleSnapshotLabel: agreement.vehicleSnapshotLabel,
      vehicleSnapshotRegistration: agreement.vehicleSnapshotRegistration,
      ...form,
      rentalRate: Number(form.rentalRate),
      totalRentalAmount: Number(form.totalRentalAmount),
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg("Draft saved.");
  };

  const submit = () => {
    setError("");
    setOkMsg("");
    const result = store.submitRentalAgreement(agreement.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg("Submitted for demo approval.");
    setTab("approval");
  };

  const approve = () => {
    setError("");
    setOkMsg("");
    const result = store.approveRentalAgreement(agreement.id, { approverName, comments });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg(`Approved as ${result.agreement.status} (demo — not a legal e-signature).`);
  };

  const reject = () => {
    setError("");
    setOkMsg("");
    const result = store.rejectRentalAgreement(agreement.id, { approverName, reason: rejectReason });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg("Rejected in demo mode. Agreement can be edited and resubmitted.");
  };

  const cancelAgreement = () => {
    if (!window.confirm(`Cancel agreement ${agreement.agreementNumber}? This cannot be undone in the demo.`)) return;
    const result = store.cancelRentalAgreement(agreement.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOkMsg("Agreement cancelled.");
  };

  const printDoc = () => {
    setTab("preview");
    window.setTimeout(() => window.print(), 50);
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <HoldBanner />
        <div className="mt-4">
          <MigrationWarningBanner />
        </div>
      </div>

      <Panel
        title={agreement.agreementNumber}
        subtitle={`${agreement.customerSnapshotName} · ${agreement.vehicleSnapshotRegistration} · booking ${booking?.code ?? agreement.bookingId}`}
        action={
          <div className="print:hidden flex flex-wrap gap-2">
            <Link className={btnGhost} to="/car-rental-os/rental-agreements">
              Register
            </Link>
            <button type="button" className={btnGhost} onClick={printDoc}>
              Print / Save PDF
            </button>
            {canSubmitForApproval(agreement.status) && (
              <button type="button" className={btnPrimary} onClick={submit}>
                Submit for approval
              </button>
            )}
          </div>
        }
      >
        <div className="print:hidden mb-4 flex flex-wrap items-center gap-2">
          <StatusPill status={agreement.status} />
          <StatusPill status={agreement.approvalStatus} />
          <span className="text-sm text-navy/55">
            {agreement.startDate} → {agreement.endDate} · {formatMoney(agreement.totalRentalAmount, agreement.currency)}
          </span>
        </div>

        <div className="print:hidden mb-4 flex flex-wrap gap-2">
          {(
            [
              ["editor", "Editor"],
              ["preview", "Preview"],
              ["approval", "Approval"],
              ["history", "Activity"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? btnPrimary : btnGhost}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <p className="print:hidden mb-3 text-sm text-red-700">{error}</p>}
        {okMsg && <p className="print:hidden mb-3 text-sm text-emerald-700">{okMsg}</p>}

        {tab === "editor" && (
          <div className="print:hidden space-y-4">
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              {DEMO_LEGAL_DISCLAIMER}
            </p>
            {!editable && (
              <p className="text-sm text-navy/60">
                This agreement is <strong>{agreement.status}</strong> and commercial terms are locked. Use Preview or Approval.
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Company legal name">
                <input className={inputClass} disabled={!editable} value={form.companyLegalName} onChange={(e) => set("companyLegalName", e.target.value)} />
              </Field>
              <Field label="Company phone">
                <input className={inputClass} disabled={!editable} value={form.companyPhone} onChange={(e) => set("companyPhone", e.target.value)} />
              </Field>
              <Field label="Company email">
                <input className={inputClass} disabled={!editable} value={form.companyEmail} onChange={(e) => set("companyEmail", e.target.value)} />
              </Field>
              <Field label="Company address">
                <input className={inputClass} disabled={!editable} value={form.companyAddress} onChange={(e) => set("companyAddress", e.target.value)} />
              </Field>
              <Field label="Customer name">
                <input className={inputClass} disabled={!editable} value={form.customerSnapshotName} onChange={(e) => set("customerSnapshotName", e.target.value)} />
              </Field>
              <Field label="Customer phone">
                <input className={inputClass} disabled={!editable} value={form.customerSnapshotPhone} onChange={(e) => set("customerSnapshotPhone", e.target.value)} />
              </Field>
              <Field label="Customer email">
                <input className={inputClass} disabled={!editable} value={form.customerSnapshotEmail} onChange={(e) => set("customerSnapshotEmail", e.target.value)} />
              </Field>
              <Field label="Customer address">
                <input className={inputClass} disabled={!editable} value={form.customerSnapshotAddress} onChange={(e) => set("customerSnapshotAddress", e.target.value)} />
              </Field>
              <Field label="Daily rate">
                <input className={inputClass} type="number" disabled={!editable} value={form.rentalRate} onChange={(e) => set("rentalRate", Number(e.target.value))} />
              </Field>
              <Field label="Total rental amount">
                <input className={inputClass} type="number" disabled={!editable} value={form.totalRentalAmount} onChange={(e) => set("totalRentalAmount", Number(e.target.value))} />
              </Field>
            </div>
            {(
              [
                ["mileageAllowance", "Mileage allowance"],
                ["fuelPolicy", "Fuel policy"],
                ["depositTerms", "Security deposit terms"],
                ["lateReturnTerms", "Late return terms"],
                ["damageTerms", "Damage & accident responsibilities"],
                ["insuranceTerms", "Insurance & liability"],
                ["cancellationTerms", "Cancellation terms"],
                ["additionalTerms", "Additional conditions"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <textarea
                  className={`${inputClass} h-24 py-2`}
                  disabled={!editable}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                />
              </Field>
            ))}
            <div className="flex flex-wrap gap-2">
              {editable && (
                <button type="button" className={btnPrimary} onClick={saveDraft}>
                  Save draft
                </button>
              )}
              {canSubmitForApproval(agreement.status) && (
                <button type="button" className={btnGhost} onClick={submit}>
                  Submit for approval
                </button>
              )}
              {agreement.status !== "Cancelled" && agreement.status !== "Completed" && agreement.status !== "Expired" && (
                <button type="button" className={btnGhost} onClick={cancelAgreement}>
                  Cancel agreement
                </button>
              )}
              <button type="button" className={btnGhost} onClick={() => navigate(`/car-rental-os/bookings`)}>
                View bookings
              </button>
            </div>
          </div>
        )}

        <div className={tab === "preview" ? "block" : "hidden print:block"}>
            <div className="print:hidden mb-3 flex gap-2">
              <button type="button" className={btnPrimary} onClick={() => window.print()}>
                Print / Save as PDF
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={() => {
                  const blob = new Blob(
                    [
                      `<!doctype html><html><head><meta charset="utf-8"/><title>${agreement.agreementNumber}</title></head><body>`,
                      document.querySelector(".agreement-doc")?.outerHTML ?? "",
                      `</body></html>`,
                    ],
                    { type: "text/html" },
                  );
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${agreement.agreementNumber}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download HTML
              </button>
            </div>
            <AgreementDocument agreement={agreement} bookingCode={booking?.code} />
          </div>

        {tab === "approval" && (
          <div className="print:hidden space-y-4">
            <p className="text-sm text-navy/65">
              Demo-only approval workflow. No e-signature provider, no external API, and approval does not create a legally executed contract.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Approver name">
                <input className={inputClass} value={approverName} onChange={(e) => setApproverName(e.target.value)} />
              </Field>
              <Field label="Comments">
                <input className={inputClass} value={comments} onChange={(e) => setComments(e.target.value)} />
              </Field>
              <Field label="Rejection reason">
                <input className={inputClass} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              {canApproveOrReject(agreement.status) && (
                <>
                  <button type="button" className={btnPrimary} onClick={approve}>
                    Approve (demo)
                  </button>
                  <button type="button" className={btnGhost} onClick={reject}>
                    Reject with reason
                  </button>
                </>
              )}
              {!canApproveOrReject(agreement.status) && (
                <p className="text-sm text-navy/55">
                  Current status <strong>{agreement.status}</strong>
                  {agreement.approverName ? ` · last actor ${agreement.approverName}` : ""}.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === "history" && (
          <div className="print:hidden space-y-2">
            {agreement.activityHistory.length === 0 && (
              <p className="text-sm text-navy/55">No activity recorded.</p>
            )}
            {[...agreement.activityHistory].reverse().map((h) => (
              <div key={h.id} className="rounded-xl border border-navy/10 bg-[#F8F6F0] px-3 py-2 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{h.action}</strong>
                  <span className="text-navy/45">{h.at.replace("T", " ").slice(0, 19)}</span>
                </div>
                <p className="text-navy/65">
                  {h.actor}
                  {h.fromStatus || h.toStatus ? ` · ${h.fromStatus ?? "—"} → ${h.toStatus ?? "—"}` : ""}
                </p>
                <p className="mt-1 text-navy/80">{h.note}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
