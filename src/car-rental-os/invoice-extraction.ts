import type {
  CarRentalStoreSnapshot,
  ExpenseCategory,
  ExtractedField,
  InvoiceExtractionRecord,
  InvoiceExtractionStatus,
  Vehicle,
} from "./types.ts";

export const SIMULATED_EXTRACTION_LABEL = "Simulated AI Extraction — Demo Mode";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB demo limit
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/jpg"] as const;
export const ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png"] as const;

export type SampleInvoiceId = "repair-001" | "fuel-001" | "maintenance-001" | "insurance-001";

export interface SampleInvoiceSpec {
  id: SampleInvoiceId;
  title: string;
  fileName: string;
  mimeType: string;
  category: ExpenseCategory;
  vehicleRegistrationHint: string;
  supplierName: string;
  supplierGstin: string;
  supplierAddress: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  description: string;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  paymentStatus: string;
  /** Fields intentionally lower-confidence / uncertain for demo review. */
  uncertainFields?: string[];
}

export const SAMPLE_INVOICES: SampleInvoiceSpec[] = [
  {
    id: "repair-001",
    title: "Body repair & paint",
    fileName: "MyTVS-Repair-INV-78421.pdf",
    mimeType: "application/pdf",
    category: "Maintenance",
    vehicleRegistrationHint: "TS09 GN 1001",
    supplierName: "MyTVS Workshop Hyderabad",
    supplierGstin: "36AABCT1234A1Z9",
    supplierAddress: "Plot 8, Kukatpally Auto Hub, Hyderabad 500072",
    invoiceNumber: "MTVS-78421",
    invoiceDate: "2026-03-08",
    dueDate: "2026-03-22",
    description: "Front bumper repair, paint blend and alignment check",
    taxableAmount: 12500,
    cgst: 1125,
    sgst: 1125,
    igst: 0,
    paymentStatus: "Unpaid",
    uncertainFields: ["vehicleRegistration"],
  },
  {
    id: "fuel-001",
    title: "Fleet fuel fill",
    fileName: "IOC-Fuel-INV-55210.jpg",
    mimeType: "image/jpeg",
    category: "Fuel",
    vehicleRegistrationHint: "TS09 GN 1002",
    supplierName: "Indian Oil Fleet Card — Madhapur",
    supplierGstin: "36AAACI1681G1ZM",
    supplierAddress: "HITEC City Fuel Station, Hyderabad 500081",
    invoiceNumber: "IOC-55210",
    invoiceDate: "2026-03-12",
    dueDate: "",
    description: "Diesel fill 48.2 L · fleet card",
    taxableAmount: 4200,
    cgst: 378,
    sgst: 378,
    igst: 0,
    paymentStatus: "Paid",
  },
  {
    id: "maintenance-001",
    title: "Periodic service",
    fileName: "Bosch-Service-INV-33108.png",
    mimeType: "image/png",
    category: "Maintenance",
    vehicleRegistrationHint: "TS09 GN 1005",
    supplierName: "Bosch Car Service Gachibowli",
    supplierGstin: "36AABCB9988B1Z2",
    supplierAddress: "Survey 21, Gachibowli, Hyderabad 500032",
    invoiceNumber: "BCS-33108",
    invoiceDate: "2026-03-05",
    dueDate: "2026-03-20",
    description: "Periodic service · oil + filters + cabin filter",
    taxableAmount: 7800,
    cgst: 702,
    sgst: 702,
    igst: 0,
    paymentStatus: "Unpaid",
    uncertainFields: ["dueDate"],
  },
  {
    id: "insurance-001",
    title: "Motor insurance premium",
    fileName: "Acko-Insurance-INV-99012.pdf",
    mimeType: "application/pdf",
    category: "Insurance",
    vehicleRegistrationHint: "TS09 GN 1003",
    supplierName: "Acko General Insurance Ltd",
    supplierGstin: "27AABCA1234A1Z5",
    supplierAddress: "Registered office — Mumbai (demo address)",
    invoiceNumber: "ACKO-99012",
    invoiceDate: "2026-03-01",
    dueDate: "2026-03-15",
    description: "Comprehensive motor premium — annual instalment",
    taxableAmount: 18500,
    cgst: 0,
    sgst: 0,
    igst: 3330,
    paymentStatus: "Paid",
  },
];

function field<T>(
  value: T,
  confidence: number,
  opts?: { uncertain?: boolean; missing?: boolean },
): ExtractedField<T> {
  return {
    value,
    confidence,
    reviewStatus: opts?.missing ? "Missing" : "Unreviewed",
    uncertain: opts?.uncertain || undefined,
  };
}

export function validateUploadFile(file: { name: string; type: string; size: number }): string | null {
  const lower = file.name.toLowerCase();
  const extOk = ALLOWED_EXTENSIONS.some((e) => lower.endsWith(e));
  const mimeOk =
    !file.type ||
    ALLOWED_MIME.includes(file.type as (typeof ALLOWED_MIME)[number]) ||
    file.type === "image/jpg";
  if (!extOk && !mimeOk) return "Only PDF, JPG and PNG invoices are supported in this demo.";
  if (file.size <= 0) return "File is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return `File exceeds ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB demo limit.`;
  return null;
}

export function resolveSampleIdFromFileName(fileName: string): SampleInvoiceId | null {
  const n = fileName.toLowerCase();
  if (n.includes("repair") || n.includes("mtvs") || n.includes("bumper")) return "repair-001";
  if (n.includes("fuel") || n.includes("ioc") || n.includes("diesel")) return "fuel-001";
  if (n.includes("service") || n.includes("bosch") || n.includes("maintenance")) return "maintenance-001";
  if (n.includes("insurance") || n.includes("acko") || n.includes("premium")) return "insurance-001";
  return null;
}

export function findVehicleByRegistration(vehicles: Vehicle[], registration: string): Vehicle | undefined {
  const norm = registration.replace(/\s+/g, "").toUpperCase();
  return vehicles.find((v) => v.registrationNumber.replace(/\s+/g, "").toUpperCase() === norm);
}

/** Deterministic simulated extraction — never claims live OCR. */
export function simulateExtraction(
  sample: SampleInvoiceSpec,
  vehicles: Vehicle[],
): Pick<
  InvoiceExtractionRecord,
  | "supplierName"
  | "supplierGstin"
  | "supplierAddress"
  | "invoiceNumber"
  | "invoiceDate"
  | "dueDate"
  | "vehicleRegistration"
  | "vehicleId"
  | "vehicleLabel"
  | "category"
  | "description"
  | "taxableAmount"
  | "cgst"
  | "sgst"
  | "igst"
  | "totalGst"
  | "invoiceTotal"
  | "paymentStatus"
  | "currency"
> {
  const vehicle = findVehicleByRegistration(vehicles, sample.vehicleRegistrationHint);
  const uncertain = new Set(sample.uncertainFields ?? []);
  const totalGst = round2(sample.cgst + sample.sgst + sample.igst);
  const invoiceTotal = round2(sample.taxableAmount + totalGst);
  return {
    supplierName: field(sample.supplierName, 0.96),
    supplierGstin: field(sample.supplierGstin, 0.93),
    supplierAddress: field(sample.supplierAddress, 0.88),
    invoiceNumber: field(sample.invoiceNumber, 0.97),
    invoiceDate: field(sample.invoiceDate, 0.95),
    dueDate: field(sample.dueDate, sample.dueDate ? 0.8 : 0.4, {
      missing: !sample.dueDate,
      uncertain: uncertain.has("dueDate") || !sample.dueDate,
    }),
    vehicleRegistration: field(sample.vehicleRegistrationHint, uncertain.has("vehicleRegistration") ? 0.62 : 0.91, {
      uncertain: uncertain.has("vehicleRegistration"),
    }),
    vehicleId: field(vehicle?.id ?? "", vehicle ? 0.9 : 0.35, {
      missing: !vehicle,
      uncertain: !vehicle,
    }),
    vehicleLabel: field(
      vehicle ? `${vehicle.code} · ${vehicle.make} ${vehicle.model}` : "",
      vehicle ? 0.9 : 0.35,
      { missing: !vehicle, uncertain: !vehicle },
    ),
    category: field(sample.category, 0.92),
    description: field(sample.description, 0.86),
    taxableAmount: field(sample.taxableAmount, 0.94),
    cgst: field(sample.cgst, 0.93),
    sgst: field(sample.sgst, 0.93),
    igst: field(sample.igst, 0.93),
    totalGst: field(totalGst, 0.94),
    invoiceTotal: field(invoiceTotal, 0.95),
    paymentStatus: field(sample.paymentStatus, 0.8),
    currency: "INR",
  };
}

export function emptyExtractionFields(): ReturnType<typeof simulateExtraction> {
  const blank = <T,>(value: T): ExtractedField<T> => field(value, 0, { missing: true, uncertain: true });
  return {
    supplierName: blank(""),
    supplierGstin: blank(""),
    supplierAddress: blank(""),
    invoiceNumber: blank(""),
    invoiceDate: blank(""),
    dueDate: blank(""),
    vehicleRegistration: blank(""),
    vehicleId: blank(""),
    vehicleLabel: blank(""),
    category: blank("" as const),
    description: blank(""),
    taxableAmount: blank(0),
    cgst: blank(0),
    sgst: blank(0),
    igst: blank(0),
    totalGst: blank(0),
    invoiceTotal: blank(0),
    paymentStatus: blank(""),
    currency: "INR",
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export type InvoiceValidationIssue = { field?: string; message: string };

/** Arithmetic GST / total checks — not legal tax advice. */
export function validateInvoiceAmounts(input: {
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  invoiceTotal: number;
}): InvoiceValidationIssue[] {
  const issues: InvoiceValidationIssue[] = [];
  const vals = [input.taxableAmount, input.cgst, input.sgst, input.igst, input.totalGst, input.invoiceTotal];
  if (vals.some((v) => Number.isNaN(v))) {
    issues.push({ message: "Amounts must be numeric." });
    return issues;
  }
  if (vals.some((v) => v < 0)) issues.push({ message: "Amounts cannot be negative." });
  const sumGst = round2(input.cgst + input.sgst + input.igst);
  if (Math.abs(sumGst - round2(input.totalGst)) > 0.05) {
    issues.push({
      field: "totalGst",
      message: `Total GST (${input.totalGst}) must equal CGST+SGST+IGST (${sumGst}).`,
    });
  }
  if (input.igst > 0 && (input.cgst > 0 || input.sgst > 0)) {
    issues.push({
      field: "igst",
      message: "IGST should not be combined with CGST/SGST for the same taxable supply in this demo.",
    });
  }
  const expectedTotal = round2(input.taxableAmount + input.totalGst);
  if (Math.abs(expectedTotal - round2(input.invoiceTotal)) > 0.05) {
    issues.push({
      field: "invoiceTotal",
      message: `Invoice total (${input.invoiceTotal}) must equal taxable + GST (${expectedTotal}).`,
    });
  }
  return issues;
}

export function validateBeforeSave(input: {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  vehicleId: string;
  category: string;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  invoiceTotal: number;
}): InvoiceValidationIssue[] {
  const issues: InvoiceValidationIssue[] = [];
  if (!input.supplierName.trim()) issues.push({ field: "supplierName", message: "Supplier is required." });
  if (!input.invoiceNumber.trim()) issues.push({ field: "invoiceNumber", message: "Invoice number is required." });
  if (!input.invoiceDate.trim()) issues.push({ field: "invoiceDate", message: "Invoice date is required." });
  if (!input.vehicleId.trim()) issues.push({ field: "vehicleId", message: "Vehicle allocation is required." });
  if (!input.category.trim()) issues.push({ field: "category", message: "Expense category is required." });
  issues.push(...validateInvoiceAmounts(input));
  return issues;
}

export function deriveNeedsReview(record: Pick<InvoiceExtractionRecord, "supplierName" | "invoiceNumber" | "invoiceDate" | "vehicleId" | "category" | "taxableAmount" | "totalGst" | "invoiceTotal" | "dueDate" | "vehicleRegistration">): boolean {
  const fields = [
    record.supplierName,
    record.invoiceNumber,
    record.invoiceDate,
    record.vehicleId,
    record.category,
    record.taxableAmount,
    record.totalGst,
    record.invoiceTotal,
    record.dueDate,
    record.vehicleRegistration,
  ];
  return fields.some((f) => f.uncertain || f.confidence < 0.85 || f.reviewStatus === "Missing" || (typeof f.value === "string" && !f.value));
}

export function nextStatusAfterExtract(needsReview: boolean): InvoiceExtractionStatus {
  return needsReview ? "NeedsReview" : "Extracted";
}

export function confidenceTone(confidence: number): "high" | "medium" | "low" {
  if (confidence >= 0.9) return "high";
  if (confidence >= 0.75) return "medium";
  return "low";
}

export function buildExtractionActivity(
  action: string,
  actor: string,
  note: string,
  fromStatus?: InvoiceExtractionStatus,
  toStatus?: InvoiceExtractionStatus,
) {
  return {
    id: `ixa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    action,
    actor,
    note,
    fromStatus,
    toStatus,
  };
}

export function getSample(id: SampleInvoiceId): SampleInvoiceSpec {
  const s = SAMPLE_INVOICES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown sample invoice ${id}`);
  return s;
}

/** Seed helper — pre-built extraction rows without claiming live OCR. */
export function buildSeedInvoiceExtractions(
  workspaceId: string,
  vehicles: Vehicle[],
): InvoiceExtractionRecord[] {
  const now = "2026-03-15T10:00:00.000Z";
  const repair = getSample("repair-001");
  const extracted = simulateExtraction(repair, vehicles);
  const needsReview = deriveNeedsReview(extracted as InvoiceExtractionRecord);
  return [
    {
      id: "ix-001",
      workspaceId,
      code: "IX-2026-001",
      status: needsReview ? "NeedsReview" : "Extracted",
      sampleId: repair.id,
      fileName: repair.fileName,
      mimeType: repair.mimeType,
      fileSizeBytes: 184320,
      blobKey: null,
      ...extracted,
      savedExpenseId: null,
      activityHistory: [
        {
          id: "ixa-seed-1",
          at: now,
          action: "Seeded",
          actor: "Demo seed",
          note: `${SIMULATED_EXTRACTION_LABEL} · sample ${repair.id}`,
          toStatus: needsReview ? "NeedsReview" : "Extracted",
        },
      ],
      createdAt: now,
      updatedAt: now,
      extractedAt: now,
      reviewedAt: null,
      savedAt: null,
    },
  ];
}

export function expenseAlreadyLinked(
  snap: CarRentalStoreSnapshot,
  extractionId: string,
): boolean {
  return (snap.expenses ?? []).some((e) => e.sourceExtractionId === extractionId);
}
