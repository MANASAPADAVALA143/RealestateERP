import { Link } from "react-router-dom";
import { HoldBanner, Panel, btnPrimary } from "../ui";

const SCHEMAS = [
  ["Customer", "Driving licence, passport, identity"],
  ["Fleet", "Vehicle RC, insurance, registration"],
  ["Agreements", "Owner rent agreement and amendments"],
  ["AP", "Maintenance, fuel and supplier invoices"],
  ["AR", "Customer rental invoices and payment receipts"],
  ["Corporate", "Corporate registration and rental contracts"],
];

export function DocumentsPage() {
  return (
    <div className="space-y-6">
      <HoldBanner />
      <Panel
        title="Document centre"
        subtitle="Schema inventory · Phase E invoice intelligence is live in demo mode"
        action={
          <Link to="/car-rental-os/invoice-intelligence" className={btnPrimary}>
            Open Invoice Intelligence
          </Link>
        }
      >
        <div className="rounded-xl border border-dashed border-navy/20 bg-[#F8F6F0] p-6">
          <p className="font-serif text-lg text-navy">Vehicle expense invoices</p>
          <p className="mt-2 max-w-2xl text-sm text-navy/65">
            Phase E ships a local <strong>Simulated AI Extraction — Demo Mode</strong> workspace for
            fuel, repair, servicing and insurance bills. Upload or use sample invoices, review with
            source evidence, then save into the vehicle expense register. No live OCR, external AI
            APIs, or production storage.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-navy/10 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/45">
                Left pane
              </p>
              <p className="mt-2 text-sm text-navy">Original document preview (PDF / image / sample SVG)</p>
            </div>
            <div className="rounded-xl border border-navy/10 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/45">
                Right pane
              </p>
              <p className="mt-2 text-sm text-navy">
                Extracted fields · confidence · human review · GST arithmetic validation
              </p>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Extraction schemas (first release targets)" subtitle="Separate schemas per business document">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-[11px] uppercase tracking-[0.14em] text-navy/50">
                <th className="py-2 pr-3 font-semibold">Business area</th>
                <th className="py-2 font-semibold">Documents</th>
              </tr>
            </thead>
            <tbody>
              {SCHEMAS.map(([area, docs]) => (
                <tr key={area} className="border-b border-navy/5">
                  <td className="py-3 pr-3 font-medium text-navy">{area}</td>
                  <td className="py-3 text-navy/70">{docs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
