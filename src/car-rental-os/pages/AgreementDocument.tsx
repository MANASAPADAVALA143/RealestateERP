import { DEMO_LEGAL_DISCLAIMER } from "../rental-agreement";
import type { CustomerRentalAgreement } from "../types";
import { formatMoney } from "../calc";

/** A4-oriented printable customer rental agreement document. */
export function AgreementDocument({
  agreement,
  bookingCode,
}: {
  agreement: CustomerRentalAgreement;
  bookingCode?: string;
}) {
  return (
    <article className="agreement-doc mx-auto max-w-[210mm] bg-white text-[#0A1628] shadow-sm print:shadow-none">
      <header className="border-b-2 border-[#C79A2B] px-8 pb-5 pt-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C79A2B]">
              Gnanova Pro · Car Rental OS
            </p>
            <h1 className="mt-1 font-serif text-3xl text-navy">Customer Rental Agreement</h1>
            <p className="mt-1 text-sm text-navy/60">{agreement.companyLegalName}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-navy">{agreement.agreementNumber}</p>
            <p className="text-navy/55">Issue date {agreement.issueDate}</p>
            <p className="text-navy/55">Status {agreement.status}</p>
          </div>
        </div>
      </header>

      <div className="space-y-5 px-8 py-6 text-sm leading-relaxed">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {DEMO_LEGAL_DISCLAIMER}
        </p>

        <section className="grid gap-4 md:grid-cols-2">
          <div>
            <h2 className="font-serif text-lg text-navy">Rental company</h2>
            <p className="mt-1 font-medium">{agreement.companyLegalName}</p>
            <p className="text-navy/65">{agreement.companyAddress}</p>
            <p className="text-navy/65">
              {agreement.companyPhone} · {agreement.companyEmail}
            </p>
          </div>
          <div>
            <h2 className="font-serif text-lg text-navy">Customer</h2>
            <p className="mt-1 font-medium">{agreement.customerSnapshotName}</p>
            <p className="text-navy/65">{agreement.customerSnapshotAddress}</p>
            <p className="text-navy/65">
              {agreement.customerSnapshotPhone} · {agreement.customerSnapshotEmail}
            </p>
          </div>
        </section>

        <section>
          <h2 className="font-serif text-lg text-navy">Vehicle & booking</h2>
          <div className="mt-2 grid gap-2 rounded-xl border border-navy/10 bg-[#F8F6F0] p-3 md:grid-cols-2">
            <p>
              <span className="text-[11px] uppercase tracking-[0.14em] text-navy/45">Vehicle</span>
              <br />
              <strong>{agreement.vehicleSnapshotLabel}</strong>
            </p>
            <p>
              <span className="text-[11px] uppercase tracking-[0.14em] text-navy/45">Registration</span>
              <br />
              <strong>{agreement.vehicleSnapshotRegistration}</strong>
            </p>
            <p>
              <span className="text-[11px] uppercase tracking-[0.14em] text-navy/45">Booking</span>
              <br />
              <strong>{bookingCode ?? agreement.bookingId}</strong>
            </p>
            <p>
              <span className="text-[11px] uppercase tracking-[0.14em] text-navy/45">Rental period</span>
              <br />
              <strong>
                {agreement.startDate} → {agreement.endDate} ({agreement.rentalDurationDays} days)
              </strong>
            </p>
          </div>
        </section>

        <section>
          <h2 className="font-serif text-lg text-navy">Commercial summary</h2>
          <table className="mt-2 w-full border-collapse text-sm">
            <tbody>
              <tr className="border-b border-navy/10">
                <td className="py-2 text-navy/60">Daily rental rate</td>
                <td className="py-2 text-right font-semibold">
                  {formatMoney(agreement.rentalRate, agreement.currency)}
                </td>
              </tr>
              <tr className="border-b border-navy/10">
                <td className="py-2 text-navy/60">Duration</td>
                <td className="py-2 text-right font-semibold">{agreement.rentalDurationDays} days</td>
              </tr>
              <tr>
                <td className="py-2 text-navy/60">Agreed rental amount</td>
                <td className="py-2 text-right font-serif text-xl text-navy">
                  {formatMoney(agreement.totalRentalAmount, agreement.currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {(
          [
            ["Mileage allowance", agreement.mileageAllowance],
            ["Fuel policy", agreement.fuelPolicy],
            ["Security deposit", agreement.depositTerms],
            ["Late return", agreement.lateReturnTerms],
            ["Damage & accidents", agreement.damageTerms],
            ["Insurance & liability", agreement.insuranceTerms],
            ["Cancellation", agreement.cancellationTerms],
            ["Additional conditions", agreement.additionalTerms],
          ] as const
        ).map(([title, body]) => (
          <section key={title}>
            <h2 className="font-serif text-lg text-navy">{title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-navy/75">{body}</p>
          </section>
        ))}

        <section className="grid gap-8 pt-4 md:grid-cols-2">
          <div className="rounded-xl border border-dashed border-navy/25 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/45">
              Customer signature
            </p>
            <div className="mt-10 border-b border-navy/30" />
            <p className="mt-2 text-xs text-navy/50">Name / Date</p>
          </div>
          <div className="rounded-xl border border-dashed border-navy/25 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/45">
              Company authorised signatory
            </p>
            <div className="mt-10 border-b border-navy/30" />
            <p className="mt-2 text-xs text-navy/50">
              {agreement.approverName
                ? `Demo approver: ${agreement.approverName}${agreement.approvedAt ? ` · ${agreement.approvedAt.slice(0, 10)}` : ""}`
                : "Name / Date"}
            </p>
          </div>
        </section>
      </div>

      <footer className="border-t border-navy/10 px-8 py-4 text-[11px] text-navy/45">
        <div className="flex justify-between gap-3">
          <span>
            {agreement.agreementNumber} · Gnanova Pro demo document · Not a legally executed contract
          </span>
          <span className="agreement-page-footer">Page 1</span>
        </div>
      </footer>
    </article>
  );
}
