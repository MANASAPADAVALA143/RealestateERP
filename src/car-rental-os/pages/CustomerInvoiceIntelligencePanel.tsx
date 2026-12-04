import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CUSTOMER_SAMPLE_INVOICES,
  CUSTOMER_EXTRACTION_LABEL,
  type CustomerSampleId,
} from "../customer-invoice-extraction";
import { useCarRentalStore } from "../hooks";
import { formatMoney } from "../calc";
import { btnGhost, btnPrimary } from "../ui";

export function CustomerInvoiceIntelligencePanel() {
  const { snap, store } = useCarRentalStore();
  const [selectedId, setSelectedId] = useState<string | null>(
    snap.customerInvoiceExtractions?.[0]?.id ?? null,
  );
  const [msg, setMsg] = useState("");

  const records = snap.customerInvoiceExtractions ?? [];
  const selected = records.find((r) => r.id === selectedId) ?? records[0] ?? null;

  const customers = snap.customers ?? [];
  const vehicles = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  const bookings = snap.bookings ?? [];

  const stats = useMemo(() => {
    return {
      total: records.length,
      needsReview: records.filter((r) => r.status === "NeedsReview" || r.status === "Extracted").length,
      approved: records.filter((r) => r.status === "Approved").length,
    };
  }, [records]);

  const loadSample = (id: CustomerSampleId) => {
    const res = store.startCustomerSampleExtraction(id);
    if (res.ok) {
      setSelectedId(res.record.id);
      setMsg(`Loaded ${res.record.fileName}`);
    } else setMsg(res.error);
  };

  const runExtract = () => {
    if (!selected) return;
    const res = store.runCustomerExtraction(selected.id);
    if (res.ok) {
      setSelectedId(res.record.id);
      setMsg("Extraction complete (simulated)");
    } else setMsg(res.error);
  };

  const approve = () => {
    if (!selected) return;
    const res = store.approveCustomerExtraction(selected.id);
    if (res.ok) {
      setSelectedId(res.record.id);
      setMsg(`Approved → ${res.invoice.invoiceNumber} receivable created`);
    } else setMsg(res.error);
  };

  const patch = (partial: Parameters<typeof store.updateCustomerExtraction>[1]) => {
    if (!selected) return;
    const res = store.updateCustomerExtraction(selected.id, partial);
    if (res.ok) setSelectedId(res.record.id);
    else setMsg(res.error);
  };

  const onFile = async (file: File | null) => {
    if (!file) return;
    const res = store.uploadCustomerInvoiceFile({
      fileName: file.name,
      mimeType: file.type || "application/pdf",
      fileSizeBytes: file.size,
      blobKey: null,
    });
    if (!res.ok) {
      setMsg(res.error);
      return;
    }
    setSelectedId(res.record.id);
    const extracted = store.runCustomerExtraction(res.record.id);
    setMsg(extracted.ok ? "Uploaded and extracted (simulated)" : extracted.error);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-sm text-teal-950">
        <strong>Customer Rental Invoices</strong> — {CUSTOMER_EXTRACTION_LABEL}. Approval creates AR invoice;
        never auto-marks paid. Vendor expense workflow remains on the other tab.
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-navy/10 bg-white p-3 text-sm">
          <p className="text-xs uppercase text-navy/45">Extractions</p>
          <p className="text-xl font-semibold">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-navy/10 bg-white p-3 text-sm">
          <p className="text-xs uppercase text-navy/45">Needs review</p>
          <p className="text-xl font-semibold">{stats.needsReview}</p>
        </div>
        <div className="rounded-xl border border-navy/10 bg-white p-3 text-sm">
          <p className="text-xs uppercase text-navy/45">Approved to AR</p>
          <p className="text-xl font-semibold">{stats.approved}</p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[240px_1fr_1fr]">
        <div className="rounded-2xl border border-navy/10 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy/45">History</p>
          <ul className="max-h-[420px] space-y-1 overflow-auto text-sm">
            {records.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`w-full rounded-lg px-2 py-2 text-left ${selected?.id === r.id ? "bg-[#C79A2B]/15" : "hover:bg-navy/5"}`}
                  onClick={() => setSelectedId(r.id)}
                >
                  <p className="font-medium">{r.invoiceNumber.value || r.code}</p>
                  <p className="text-[11px] text-navy/50">{r.status} · {r.customerName.value || "—"}</p>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-2">
            <p className="text-[10px] font-semibold uppercase text-navy/45">Demo samples</p>
            {CUSTOMER_SAMPLE_INVOICES.map((s) => (
              <button key={s.id} type="button" className={`${btnGhost} w-full justify-start text-xs`} onClick={() => loadSample(s.id)}>
                {s.title}
              </button>
            ))}
            <label className={`${btnGhost} w-full cursor-pointer text-xs`}>
              Upload PDF/JPG/PNG
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(e) => onFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-navy/10 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-navy/45">Document</p>
          {selected ? (
            <div className="mt-2 space-y-2 text-sm">
              <p className="font-medium">{selected.fileName}</p>
              <p className="text-xs text-navy/50">{selected.mimeType} · {(selected.fileSizeBytes / 1024).toFixed(0)} KB</p>
              <div className="rounded-xl border border-dashed border-navy/20 bg-[#F8F6F0] p-4 text-xs text-navy/70">
                <p className="font-semibold text-navy">{selected.customerName.value || "Customer"}</p>
                <p>Invoice {selected.invoiceNumber.value || "—"}</p>
                <p>
                  Period {selected.rentalStart.value} → {selected.rentalEnd.value}
                </p>
                <p>Vehicle {selected.vehicleRegistration.value}</p>
                <p className="mt-2 text-base font-semibold text-navy">
                  {formatMoney(selected.invoiceTotal.value || 0, "INR")}
                </p>
                <p className="mt-2 text-[11px] text-navy/45">Simulated preview — original bytes stored when uploaded via IndexedDB.</p>
              </div>
              {selected.status === "Uploaded" && (
                <button type="button" className={btnPrimary} onClick={runExtract}>
                  Run simulated extraction
                </button>
              )}
            </div>
          ) : (
            <p className="mt-6 text-sm text-navy/50">Select or load a sample.</p>
          )}
        </div>

        <div className="rounded-2xl border border-navy/10 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-navy/45">Human review</p>
          {!selected ? (
            <p className="mt-6 text-sm text-navy/50">No record selected.</p>
          ) : (
            <div className="mt-2 space-y-2 text-sm">
              {(
                [
                  ["Invoice #", "invoiceNumber", selected.invoiceNumber.value],
                  ["Invoice date", "invoiceDate", selected.invoiceDate.value],
                  ["Due date", "dueDate", selected.dueDate.value],
                  ["Customer", "customerName", selected.customerName.value],
                  ["GSTIN", "customerGstin", selected.customerGstin.value],
                  ["Vehicle reg", "vehicleRegistration", selected.vehicleRegistration.value],
                  ["Booking", "bookingCode", selected.bookingCode.value],
                  ["Rental start", "rentalStart", selected.rentalStart.value],
                  ["Rental end", "rentalEnd", selected.rentalEnd.value],
                ] as const
              ).map(([label, key, value]) => (
                <label key={key} className="block text-xs">
                  <span className="text-navy/45">{label}</span>
                  <input
                    className="mt-0.5 w-full rounded-lg border border-navy/15 px-2 py-1.5 text-sm"
                    value={value}
                    disabled={!!selected.savedInvoiceId}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                </label>
              ))}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["Taxable", "taxableAmount", selected.taxableAmount.value],
                    ["CGST", "cgst", selected.cgst.value],
                    ["SGST", "sgst", selected.sgst.value],
                    ["Total", "invoiceTotal", selected.invoiceTotal.value],
                  ] as const
                ).map(([label, key, value]) => (
                  <label key={key} className="block text-xs">
                    <span className="text-navy/45">{label}</span>
                    <input
                      type="number"
                      className="mt-0.5 w-full rounded-lg border border-navy/15 px-2 py-1.5 text-sm"
                      value={value}
                      disabled={!!selected.savedInvoiceId}
                      onChange={(e) => patch({ [key]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>

              <label className="block text-xs">
                <span className="text-navy/45">Match customer</span>
                <select
                  className="mt-0.5 w-full rounded-lg border border-navy/15 px-2 py-1.5 text-sm"
                  value={selected.matchedCustomerId ?? ""}
                  disabled={!!selected.savedInvoiceId}
                  onChange={(e) => patch({ matchedCustomerId: e.target.value || null })}
                >
                  <option value="">—</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-navy/45">Match vehicle</span>
                <select
                  className="mt-0.5 w-full rounded-lg border border-navy/15 px-2 py-1.5 text-sm"
                  value={selected.matchedVehicleId ?? ""}
                  disabled={!!selected.savedInvoiceId}
                  onChange={(e) => patch({ matchedVehicleId: e.target.value || null })}
                >
                  <option value="">—</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.registrationNumber} · {v.make} {v.model}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-navy/45">Match booking</span>
                <select
                  className="mt-0.5 w-full rounded-lg border border-navy/15 px-2 py-1.5 text-sm"
                  value={selected.matchedBookingId ?? ""}
                  disabled={!!selected.savedInvoiceId}
                  onChange={(e) => patch({ matchedBookingId: e.target.value || null })}
                >
                  <option value="">—</option>
                  {bookings.map((b) => {
                    const customer = customers.find((c) => c.id === b.customerId);
                    return (
                      <option key={b.id} value={b.id}>
                        {b.code} · {customer?.name ?? b.customerId}
                      </option>
                    );
                  })}
                </select>
              </label>

              {!selected.savedInvoiceId ? (
                <button type="button" className={btnPrimary} onClick={approve}>
                  Approve → create receivable
                </button>
              ) : (
                <Link className="text-sm font-medium text-[#C79A2B]" to={`/car-rental-os/rental-billing/${selected.savedInvoiceId}`}>
                  Open created invoice →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
      {msg && <p className="text-sm text-navy/70">{msg}</p>}
    </div>
  );
}
