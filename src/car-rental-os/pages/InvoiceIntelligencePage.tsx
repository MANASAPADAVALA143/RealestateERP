import { useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCarRentalStore } from "../hooks";
import {
  SAMPLE_INVOICES,
  SIMULATED_EXTRACTION_LABEL,
  getSample,
  validateInvoiceAmounts,
  type SampleInvoiceId,
} from "../invoice-extraction";
import {
  docsStorageNote,
  getDocumentObjectUrl,
  revokeDocumentObjectUrl,
  saveInvoiceBlob,
} from "../invoice-docs";
import type { ExpenseCategory, ExtractedField, InvoiceExtractionRecord, InvoiceExtractionStatus } from "../types";
import { CustomerInvoiceIntelligencePanel } from "./CustomerInvoiceIntelligencePanel";
import { SampleInvoicePreview } from "./SampleInvoicePreview";
import { HoldBanner } from "../ui";

const STATUS_FILTERS: Array<"all" | InvoiceExtractionStatus> = [
  "all",
  "Uploaded",
  "ExtractionPending",
  "Extracted",
  "NeedsReview",
  "Reviewed",
  "Saved",
  "Rejected",
];

const CATEGORIES: ExpenseCategory[] = [
  "Maintenance",
  "Fuel",
  "Insurance",
  "Registration",
  "Tyres",
  "Cleaning",
  "Permits",
  "Other",
];

function inr(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

function confColor(c: number) {
  if (c >= 0.9) return "bg-emerald-500";
  if (c >= 0.75) return "bg-amber-500";
  return "bg-rose-500";
}

function FieldRow({
  label,
  field,
  onChange,
  type = "text",
}: {
  label: string;
  field: ExtractedField<string | number>;
  onChange: (value: string) => void;
  type?: "text" | "number" | "date";
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-navy/50">{label}</span>
        <span className="flex items-center gap-1.5 text-[10px] text-navy/55">
          <span
            className={`inline-block h-1.5 w-6 rounded-full ${confColor(field.confidence)}`}
            title={`Confidence ${(field.confidence * 100).toFixed(0)}%`}
          />
          {(field.confidence * 100).toFixed(0)}%
          {field.uncertain || field.reviewStatus === "Missing" ? (
            <span className="rounded bg-amber-100 px-1 text-amber-800">
              {field.reviewStatus === "Missing" ? "missing" : "uncertain"}
            </span>
          ) : null}
          {field.reviewStatus === "Corrected" ? (
            <span className="rounded bg-sky-100 px-1 text-sky-800">corrected</span>
          ) : null}
        </span>
      </div>
      <input
        type={type}
        className="w-full rounded-lg border border-navy/15 bg-white px-2.5 py-1.5 text-sm text-navy"
        value={field.value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function InvoiceIntelligencePage() {
  const [params, setParams] = useSearchParams();
  const mode = params.get("mode") === "customer" ? "customer" : "vendor";
  const { snap, store } = useCarRentalStore();
  const vehicles = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  const extractions = snap.invoiceExtractions ?? [];
  const [statusFilter, setStatusFilter] = useState<"all" | InvoiceExtractionStatus>("all");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(extractions[0]?.id ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const modeSwitcher = (
    <div className="mb-4 flex flex-wrap gap-2">
      <button
        type="button"
        className={`rounded-full px-4 py-1.5 text-sm font-semibold ${mode === "customer" ? "bg-navy text-white" : "border border-navy/15 text-navy"}`}
        onClick={() => setParams({ mode: "customer" })}
      >
        Customer Rental Invoices
      </button>
      <button
        type="button"
        className={`rounded-full px-4 py-1.5 text-sm font-semibold ${mode === "vendor" ? "bg-navy text-white" : "border border-navy/15 text-navy"}`}
        onClick={() => setParams({ mode: "vendor" })}
      >
        Vendor Expense Invoices
      </button>
    </div>
  );

  if (mode === "customer") {
    return (
      <div className="space-y-4">
        <HoldBanner />
        {modeSwitcher}
        <CustomerInvoiceIntelligencePanel />
      </div>
    );
  }

  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return [...extractions]
      .filter((r) => (statusFilter === "all" ? true : r.status === statusFilter))
      .filter((r) => {
        if (!qq) return true;
        const hay = [
          r.id,
          r.code,
          r.fileName,
          r.supplierName.value,
          r.invoiceNumber.value,
          r.vehicleRegistration.value,
          String(r.category.value),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(qq);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [extractions, statusFilter, q]);

  const selected: InvoiceExtractionRecord | undefined =
    extractions.find((r) => r.id === selectedId) ?? rows[0];

  const liveIssues = useMemo(() => {
    if (!selected) return [];
    if (!["Extracted", "NeedsReview", "Reviewed", "Saved"].includes(selected.status)) return [];
    return validateInvoiceAmounts({
      taxableAmount: selected.taxableAmount.value,
      cgst: selected.cgst.value,
      sgst: selected.sgst.value,
      igst: selected.igst.value,
      totalGst: selected.totalGst.value,
      invoiceTotal: selected.invoiceTotal.value,
    });
  }, [selected]);

  async function loadPreview(rec: InvoiceExtractionRecord) {
    if (previewUrl) {
      revokeDocumentObjectUrl(previewUrl);
      setPreviewUrl(null);
    }
    if (!rec.blobKey || rec.sampleId) return;
    try {
      const url = await getDocumentObjectUrl(rec.blobKey);
      setPreviewUrl(url);
    } catch {
      setPreviewUrl(null);
    }
  }

  async function onSelect(id: string) {
    setSelectedId(id);
    setMsg(null);
    setErr(null);
    const rec = extractions.find((r) => r.id === id);
    if (rec) await loadPreview(rec);
  }

  async function onUploadFiles(files: FileList | File[]) {
    setErr(null);
    setMsg(null);
    for (const file of Array.from(files)) {
      setBusy(true);
      try {
        const blobKey = `blob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        try {
          await saveInvoiceBlob(blobKey, file);
        } catch {
          /* IndexedDB may be unavailable in some environments — metadata still saved */
        }
        const result = store.registerUploadedInvoice({
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSizeBytes: file.size,
          blobKey,
        });
        if (!result.ok) {
          setErr(result.error);
          continue;
        }
        setSelectedId(result.record.id);
        await loadPreview(result.record);
        setMsg(`Uploaded ${file.name}. Run Simulated AI Extraction to continue.`);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setBusy(false);
      }
    }
  }

  function startSample(id: SampleInvoiceId) {
    setErr(null);
    const result = store.startSampleInvoiceExtraction(id);
    if (!result.ok) {
      setErr(result.error);
      return;
    }
    setSelectedId(result.record.id);
    setMsg(`Loaded sample “${getSample(id).title}”. Click Simulated AI Extraction.`);
  }

  function runExtract() {
    if (!selected) return;
    setErr(null);
    const result = store.runSimulatedExtraction(selected.id);
    if (!result.ok) {
      setErr(result.error);
      return;
    }
    setSelectedId(result.record.id);
    setMsg(`${SIMULATED_EXTRACTION_LABEL} complete. Review every field before saving.`);
  }

  function patch(patch: Parameters<typeof store.updateInvoiceExtractionFields>[1]) {
    if (!selected) return;
    const result = store.updateInvoiceExtractionFields(selected.id, patch);
    if (!result.ok) setErr(result.error);
  }

  function saveExpense() {
    if (!selected) return;
    setErr(null);
    const result = store.saveExtractionAsExpense(selected.id);
    if (!result.ok) {
      setErr(result.error);
      return;
    }
    setSelectedId(result.record.id);
    setMsg(`Saved expense ${result.expense.id}. Extraction ${result.record.code} is now Saved.`);
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: extractions.length };
    for (const s of STATUS_FILTERS) {
      if (s === "all") continue;
      c[s] = extractions.filter((r) => r.status === s).length;
    }
    return c;
  }, [extractions]);

  return (
    <div className="space-y-6">
      <HoldBanner />
      {modeSwitcher}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C79A2B]">Vendor expenses · Phase E</p>
          <h1 className="font-serif text-3xl text-navy">Invoice Intelligence</h1>
          <p className="mt-1 max-w-2xl text-sm text-navy/60">
            Upload vehicle expense invoices, run <strong>{SIMULATED_EXTRACTION_LABEL}</strong>, review
            with source evidence, then save into the expense register. No live OCR or external AI.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/car-rental-os/expenses"
            className="rounded-full border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-white"
          >
            Expense register
          </Link>
          <Link
            to="/car-rental-os/profitability"
            className="rounded-full border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-white"
          >
            Profitability
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <strong>{SIMULATED_EXTRACTION_LABEL}.</strong> Fields come from deterministic demo adapters and
        sample records — not genuine OCR or live model inference. High confidence never bypasses human
        review. {docsStorageNote()}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "In extractions", value: counts.all ?? 0 },
          {
            label: "Needs review",
            value: (counts.NeedsReview ?? 0) + (counts.Extracted ?? 0) + (counts.Reviewed ?? 0),
          },
          { label: "Saved to expenses", value: counts.Saved ?? 0 },
          { label: "Rejected", value: counts.Rejected ?? 0 },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">{c.label}</p>
            <p className="mt-1 font-serif text-2xl text-navy">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-3 rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
          <h2 className="font-serif text-lg text-navy">Extraction history</h2>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search supplier, invoice, vehicle…"
            className="w-full rounded-lg border border-navy/15 px-2.5 py-1.5 text-sm"
          />
          <div className="flex flex-wrap gap-1">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  statusFilter === s ? "bg-navy text-white" : "bg-[#F8F6F0] text-navy/60"
                }`}
              >
                {s === "all" ? "all" : s} ({counts[s] ?? 0})
              </button>
            ))}
          </div>
          <ul className="max-h-[420px] space-y-1 overflow-auto">
            {rows.length === 0 ? (
              <li className="rounded-lg bg-[#F8F6F0] px-3 py-6 text-center text-sm text-navy/50">
                No extractions match.
              </li>
            ) : (
              rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => void onSelect(r.id)}
                    className={`w-full rounded-lg px-2.5 py-2 text-left text-sm ${
                      selected?.id === r.id ? "bg-[#00D4AA]/15 ring-1 ring-[#00D4AA]/40" : "hover:bg-[#F8F6F0]"
                    }`}
                  >
                    <p className="truncate font-medium text-navy">{r.supplierName.value || r.fileName}</p>
                    <p className="text-[11px] text-navy/50">
                      {r.status} · {r.invoiceNumber.value || r.code}
                    </p>
                  </button>
                </li>
              ))
            )}
          </ul>
        </aside>

        <div className="space-y-4">
          <section className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm">
            <h2 className="font-serif text-lg text-navy">Upload invoice</h2>
            <p className="mt-1 text-sm text-navy/55">
              PDF, JPG or PNG · max 8 MB · browser-local only.
            </p>
            <div
              className="mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-navy/20 bg-[#F8F6F0]/60 px-4 py-8 text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) void onUploadFiles(e.dataTransfer.files);
              }}
            >
              <p className="text-sm text-navy/70">Drag & drop invoice files here</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="mt-3 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Uploading…" : "Choose file"}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void onUploadFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="mt-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">
                Demo samples (no upload required)
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {SAMPLE_INVOICES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => startSample(s.id)}
                    className="rounded-xl border border-navy/10 bg-[#F8F6F0]/80 px-3 py-2 text-left text-sm hover:border-[#C79A2B]"
                  >
                    <p className="font-medium text-navy">{s.title}</p>
                    <p className="text-[11px] text-navy/50">
                      {s.supplierName} · {s.category} ·{" "}
                      {inr(s.taxableAmount + s.cgst + s.sgst + s.igst)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {msg ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
              {msg}
            </div>
          ) : null}
          {err ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-900">
              {err}
            </div>
          ) : null}

          {!selected ? (
            <div className="rounded-2xl border border-dashed border-navy/15 bg-white px-6 py-16 text-center text-navy/50">
              Select a sample or upload an invoice to begin the review workspace.
            </div>
          ) : (
            <section className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-lg text-navy">Original document</h2>
                    <p className="text-xs text-navy/50">
                      {selected.fileName} · {selected.mimeType} ·{" "}
                      {(selected.fileSizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <span className="rounded-full bg-navy/5 px-2.5 py-1 text-[10px] font-semibold uppercase text-navy/70">
                    {selected.status}
                  </span>
                </div>
                {selected.sampleId ? (
                  <SampleInvoicePreview sampleId={selected.sampleId as SampleInvoiceId} />
                ) : previewUrl ? (
                  selected.mimeType === "application/pdf" ? (
                    <iframe
                      title="Invoice PDF"
                      src={previewUrl}
                      className="h-[520px] w-full rounded-xl border border-navy/10"
                    />
                  ) : (
                    <div className="overflow-auto rounded-xl border border-navy/10 bg-[#F8F6F0] p-2">
                      <img
                        src={previewUrl}
                        alt={selected.fileName}
                        className="mx-auto max-h-[520px] object-contain"
                      />
                    </div>
                  )
                ) : (
                  <div className="rounded-xl bg-[#F8F6F0] px-4 py-12 text-center text-sm text-navy/50">
                    Preview unavailable (document may have expired from local storage). Metadata is
                    retained.
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={runExtract}
                    disabled={selected.status === "Saved" || selected.status === "Rejected"}
                    className="rounded-full bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Simulated AI Extraction
                  </button>
                  {selected.savedExpenseId ? (
                    <Link
                      to="/car-rental-os/expenses"
                      className="rounded-full border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-[#F8F6F0]"
                    >
                      View expense {selected.savedExpenseId}
                    </Link>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl border border-navy/10 bg-white p-4 shadow-sm">
                <h2 className="font-serif text-lg text-navy">Human review</h2>
                <p className="text-xs text-navy/50">
                  Edit fields · confidence is advisory only · validate before save
                </p>

                {!["Extracted", "NeedsReview", "Reviewed", "Saved"].includes(selected.status) ? (
                  <div className="mt-6 rounded-xl bg-[#F8F6F0] px-4 py-10 text-center text-sm text-navy/55">
                    Run Simulated AI Extraction to populate review fields.
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <FieldRow
                        label="Supplier"
                        field={selected.supplierName}
                        onChange={(v) => patch({ supplierName: v })}
                      />
                      <FieldRow
                        label="GSTIN"
                        field={selected.supplierGstin}
                        onChange={(v) => patch({ supplierGstin: v })}
                      />
                      <FieldRow
                        label="Supplier address"
                        field={selected.supplierAddress}
                        onChange={(v) => patch({ supplierAddress: v })}
                      />
                      <FieldRow
                        label="Invoice number"
                        field={selected.invoiceNumber}
                        onChange={(v) => patch({ invoiceNumber: v })}
                      />
                      <FieldRow
                        label="Invoice date"
                        field={selected.invoiceDate}
                        onChange={(v) => patch({ invoiceDate: v })}
                        type="date"
                      />
                      <FieldRow
                        label="Due date"
                        field={selected.dueDate}
                        onChange={(v) => patch({ dueDate: v })}
                        type="date"
                      />
                      <FieldRow
                        label="Vehicle registration"
                        field={selected.vehicleRegistration}
                        onChange={(v) => patch({ vehicleRegistration: v })}
                      />
                      <FieldRow
                        label="Make / model"
                        field={selected.vehicleLabel}
                        onChange={(v) => patch({ vehicleLabel: v })}
                      />
                    </div>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-navy/50">
                        Allocate vehicle
                      </span>
                      <select
                        className="mt-1 w-full rounded-lg border border-navy/15 px-2.5 py-1.5 text-sm"
                        value={selected.vehicleId.value}
                        onChange={(e) => {
                          const v = vehicles.find((x) => x.id === e.target.value);
                          patch({
                            vehicleId: e.target.value,
                            vehicleRegistration: v?.registrationNumber ?? selected.vehicleRegistration.value,
                            vehicleLabel: v
                              ? `${v.code} · ${v.make} ${v.model}`
                              : selected.vehicleLabel.value,
                          });
                        }}
                      >
                        <option value="">Select vehicle…</option>
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.registrationNumber} — {v.make} {v.model}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-navy/50">
                        Expense category
                      </span>
                      <select
                        className="mt-1 w-full rounded-lg border border-navy/15 px-2.5 py-1.5 text-sm"
                        value={selected.category.value}
                        onChange={(e) => patch({ category: e.target.value as ExpenseCategory })}
                      >
                        <option value="">Select…</option>
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <FieldRow
                      label="Description"
                      field={selected.description}
                      onChange={(v) => patch({ description: v })}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <FieldRow
                        label="Taxable amount"
                        field={selected.taxableAmount}
                        onChange={(v) => patch({ taxableAmount: Number(v) || 0 })}
                        type="number"
                      />
                      <FieldRow
                        label="CGST"
                        field={selected.cgst}
                        onChange={(v) => patch({ cgst: Number(v) || 0 })}
                        type="number"
                      />
                      <FieldRow
                        label="SGST"
                        field={selected.sgst}
                        onChange={(v) => patch({ sgst: Number(v) || 0 })}
                        type="number"
                      />
                      <FieldRow
                        label="IGST"
                        field={selected.igst}
                        onChange={(v) => patch({ igst: Number(v) || 0 })}
                        type="number"
                      />
                      <FieldRow
                        label="Total GST"
                        field={selected.totalGst}
                        onChange={(v) => patch({ totalGst: Number(v) || 0 })}
                        type="number"
                      />
                      <FieldRow
                        label="Invoice total"
                        field={selected.invoiceTotal}
                        onChange={(v) => patch({ invoiceTotal: Number(v) || 0 })}
                        type="number"
                      />
                    </div>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-navy/50">
                        Payment status
                      </span>
                      <select
                        className="mt-1 w-full rounded-lg border border-navy/15 px-2.5 py-1.5 text-sm"
                        value={selected.paymentStatus.value}
                        onChange={(e) => patch({ paymentStatus: e.target.value })}
                      >
                        <option value="Unpaid">Unpaid</option>
                        <option value="Paid">Paid</option>
                        <option value="Partial">Partial</option>
                      </select>
                    </label>

                    {liveIssues.length > 0 ? (
                      <ul className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">
                        {liveIssues.map((e) => (
                          <li key={e.message}>• {e.message}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        Arithmetic validations currently clear. Confirm vehicle allocation before save.
                        GST checks verify totals only — not legal tax compliance.
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={selected.status === "Saved" || selected.status === "Rejected"}
                        onClick={saveExpense}
                        className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                      >
                        {selected.status === "Saved" ? "Already saved" : "Validate & save expense"}
                      </button>
                      <button
                        type="button"
                        disabled={selected.status === "Saved" || selected.status === "Rejected"}
                        onClick={() => {
                          const result = store.rejectInvoiceExtraction(
                            selected.id,
                            "Rejected during review",
                          );
                          if (!result.ok) setErr(result.error);
                          else setMsg("Extraction rejected.");
                        }}
                        className="rounded-full border border-rose-300 px-4 py-2 text-sm text-rose-800 disabled:opacity-40"
                      >
                        Reject
                      </button>
                      {selected.savedExpenseId && selected.vehicleId.value ? (
                        <Link
                          to={`/car-rental-os/vehicles/${selected.vehicleId.value}`}
                          className="rounded-full border border-navy/15 px-4 py-2 text-sm text-navy"
                        >
                          Open vehicle
                        </Link>
                      ) : null}
                    </div>
                  </div>
                )}

                <div className="mt-5 border-t border-navy/10 pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-navy/45">
                    Activity
                  </p>
                  <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-navy/65">
                    {[...selected.activityHistory].reverse().map((a) => (
                      <li key={a.id}>
                        <span className="text-navy/40">
                          {a.at.slice(0, 19).replace("T", " ")}
                        </span>{" "}
                        · {a.action}
                        {a.note ? ` — ${a.note}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
