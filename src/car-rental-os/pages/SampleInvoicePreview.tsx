import { getSample, type SampleInvoiceId } from "../invoice-extraction";

/** In-app SVG stand-in for sample invoice documents (no external file required). */
export function SampleInvoicePreview({ sampleId }: { sampleId: SampleInvoiceId }) {
  const s = getSample(sampleId);
  const total = s.taxableAmount + s.cgst + s.sgst + s.igst;
  return (
    <div className="overflow-auto rounded-xl border border-navy/10 bg-[#F8F6F0] p-3">
      <svg viewBox="0 0 420 560" className="mx-auto w-full max-w-[420px] bg-white shadow-sm" role="img" aria-label={s.title}>
        <rect width="420" height="560" fill="#ffffff" />
        <rect x="0" y="0" width="420" height="8" fill="#C79A2B" />
        <text x="24" y="40" fill="#0A1628" fontFamily="Georgia, serif" fontSize="18" fontWeight="700">
          {s.supplierName.slice(0, 34)}
        </text>
        <text x="24" y="60" fill="#667" fontFamily="system-ui,sans-serif" fontSize="10">
          GSTIN {s.supplierGstin}
        </text>
        <text x="24" y="76" fill="#667" fontFamily="system-ui,sans-serif" fontSize="10">
          {s.supplierAddress.slice(0, 52)}
        </text>
        <text x="280" y="40" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          TAX INVOICE
        </text>
        <text x="396" y="56" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          {s.invoiceNumber}
        </text>
        <text x="396" y="72" fill="#667" fontFamily="system-ui,sans-serif" fontSize="10" textAnchor="end">
          Date {s.invoiceDate}
        </text>
        <line x1="24" y1="92" x2="396" y2="92" stroke="#E5E2D9" />
        <text x="24" y="118" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11">
          Bill to: Gnanova Fleet Services (Demo)
        </text>
        <text x="24" y="136" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11">
          Vehicle: {s.vehicleRegistrationHint}
        </text>
        <rect x="24" y="156" width="372" height="28" fill="#F8F6F0" />
        <text x="32" y="174" fill="#889" fontFamily="system-ui,sans-serif" fontSize="10">
          DESCRIPTION
        </text>
        <text x="300" y="174" fill="#889" fontFamily="system-ui,sans-serif" fontSize="10">
          AMOUNT (INR)
        </text>
        <text x="32" y="210" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="12">
          {s.description.slice(0, 48)}
        </text>
        <text x="388" y="210" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="12" textAnchor="end">
          {s.taxableAmount.toLocaleString("en-IN")}
        </text>
        <text x="32" y="250" fill="#667" fontFamily="system-ui,sans-serif" fontSize="11">
          Taxable
        </text>
        <text x="388" y="250" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          {s.taxableAmount.toLocaleString("en-IN")}
        </text>
        <text x="32" y="270" fill="#667" fontFamily="system-ui,sans-serif" fontSize="11">
          CGST
        </text>
        <text x="388" y="270" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          {s.cgst.toLocaleString("en-IN")}
        </text>
        <text x="32" y="290" fill="#667" fontFamily="system-ui,sans-serif" fontSize="11">
          SGST
        </text>
        <text x="388" y="290" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          {s.sgst.toLocaleString("en-IN")}
        </text>
        <text x="32" y="310" fill="#667" fontFamily="system-ui,sans-serif" fontSize="11">
          IGST
        </text>
        <text x="388" y="310" fill="#0A1628" fontFamily="system-ui,sans-serif" fontSize="11" textAnchor="end">
          {s.igst.toLocaleString("en-IN")}
        </text>
        <line x1="24" y1="326" x2="396" y2="326" stroke="#C79A2B" />
        <text x="32" y="350" fill="#0A1628" fontFamily="Georgia, serif" fontSize="16" fontWeight="700">
          Total
        </text>
        <text x="388" y="350" fill="#0A1628" fontFamily="Georgia, serif" fontSize="16" fontWeight="700" textAnchor="end">
          ₹{total.toLocaleString("en-IN")}
        </text>
        <text x="24" y="400" fill="#889" fontFamily="system-ui,sans-serif" fontSize="10">
          Category: {s.category} · Payment: {s.paymentStatus}
        </text>
        <text x="24" y="430" fill="#B45309" fontFamily="system-ui,sans-serif" fontSize="9">
          Demo sample document — Simulated AI Extraction only. Not a real tax invoice.
        </text>
        <text x="24" y="520" fill="#889" fontFamily="system-ui,sans-serif" fontSize="9">
          File: {s.fileName}
        </text>
      </svg>
    </div>
  );
}
