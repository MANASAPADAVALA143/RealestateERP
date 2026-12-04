/** Phase F — simulated customer rental invoice extraction (demo mode). */

import type {
  Booking,
  CarRentalStoreSnapshot,
  Customer,
  CustomerInvoiceExtraction,
  CustomerInvoiceExtractionStatus,
  ExtractedField,
  InvoiceExtractionActivity,
  Vehicle,
} from "./types.ts";
import { MAX_UPLOAD_BYTES, ALLOWED_MIME, ALLOWED_EXTENSIONS, round2 } from "./invoice-extraction.ts";
import { validateGstArithmetic } from "./billing.ts";

export { MAX_UPLOAD_BYTES, ALLOWED_MIME, ALLOWED_EXTENSIONS };
export const CUSTOMER_EXTRACTION_LABEL = "Simulated Customer Invoice Extraction — Demo Mode";

export type CustomerSampleId =
  | "cust-inv-001"
  | "cust-inv-002"
  | "cust-inv-003"
  | "cust-inv-004"
  | "cust-inv-005";

export interface CustomerSampleSpec {
  id: CustomerSampleId;
  title: string;
  fileName: string;
  mimeType: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  customerNameHint: string;
  customerPhone: string;
  customerEmail: string;
  customerGstin: string;
  billingAddress: string;
  vehicleRegistrationHint: string;
  bookingCodeHint: string;
  rentalStart: string;
  rentalEnd: string;
  rentalCharges: number;
  additionalCharges: number;
  discountAmount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  uncertainFields?: string[];
}

export const CUSTOMER_SAMPLE_INVOICES: CustomerSampleSpec[] = [
  {
    id: "cust-inv-001",
    title: "Aurora Hotels — partial pay seed",
    fileName: "CR-2026-001-Aurora-Hotels.pdf",
    mimeType: "application/pdf",
    invoiceNumber: "CR-2026-001",
    invoiceDate: "2026-12-01",
    dueDate: "2026-12-10",
    customerNameHint: "Aurora Hotels",
    customerPhone: "+91 40 4004 4004",
    customerEmail: "concierge@aurorahotels.example",
    customerGstin: "36AABCA4004A1Z4",
    billingAddress: "Gachibowli Outer Ring, Hyderabad 500032",
    vehicleRegistrationHint: "TS09 GN 1001",
    bookingCodeHint: "BK-",
    rentalStart: "2026-12-01",
    rentalEnd: "2026-12-05",
    rentalCharges: 25000,
    additionalCharges: 2000,
    discountAmount: 0,
    taxableAmount: 27000,
    cgst: 2430,
    sgst: 2430,
    igst: 0,
    uncertainFields: ["bookingCode"],
  },
  {
    id: "cust-inv-002",
    title: "Corporate — fully paid seed",
    fileName: "CR-2026-002-Corporate.pdf",
    mimeType: "application/pdf",
    invoiceNumber: "CR-2026-002",
    invoiceDate: "2026-11-20",
    dueDate: "2026-11-30",
    customerNameHint: "Meridian Logistics",
    customerPhone: "+91 40 4001 1001",
    customerEmail: "fleet@meridianlog.example",
    customerGstin: "36AABCM1001A1Z1",
    billingAddress: "Plot 12, HITEC City, Hyderabad 500081",
    vehicleRegistrationHint: "TS09 GN 1002",
    bookingCodeHint: "BK-",
    rentalStart: "2026-11-15",
    rentalEnd: "2026-11-25",
    rentalCharges: 45000,
    additionalCharges: 0,
    discountAmount: 0,
    taxableAmount: 45000,
    cgst: 4050,
    sgst: 4050,
    igst: 0,
  },
  {
    id: "cust-inv-003",
    title: "Overdue unpaid seed",
    fileName: "CR-2026-003-Overdue.pdf",
    mimeType: "application/pdf",
    invoiceNumber: "CR-2026-003",
    invoiceDate: "2026-11-10",
    dueDate: "2026-11-20",
    customerNameHint: "GreenField",
    customerPhone: "+91 40 4010 1010",
    customerEmail: "mobility@greenfield.example",
    customerGstin: "36AABCG1010A1ZA",
    billingAddress: "Kompally, Hyderabad 500014",
    vehicleRegistrationHint: "TS09 GN 1003",
    bookingCodeHint: "BK-",
    rentalStart: "2026-11-08",
    rentalEnd: "2026-11-12",
    rentalCharges: 20000,
    additionalCharges: 2000,
    discountAmount: 0,
    taxableAmount: 22000,
    cgst: 1980,
    sgst: 1980,
    igst: 0,
    uncertainFields: ["vehicleRegistration"],
  },
  {
    id: "cust-inv-004",
    title: "Multi-partial payments seed",
    fileName: "CR-2026-004-Ananya.pdf",
    mimeType: "image/jpeg",
    invoiceNumber: "CR-2026-004",
    invoiceDate: "2026-11-25",
    dueDate: "2026-12-05",
    customerNameHint: "Ananya Reddy",
    customerPhone: "+91 90000 7007",
    customerEmail: "ananya.reddy@example.com",
    customerGstin: "",
    billingAddress: "Jubilee Hills, Hyderabad 500033",
    vehicleRegistrationHint: "TS09 GN 1004",
    bookingCodeHint: "BK-",
    rentalStart: "2026-11-22",
    rentalEnd: "2026-11-28",
    rentalCharges: 22000,
    additionalCharges: 3000,
    discountAmount: 0,
    taxableAmount: 25000,
    cgst: 2250,
    sgst: 2250,
    igst: 0,
  },
  {
    id: "cust-inv-005",
    title: "Upload demo — not yet approved",
    fileName: "CR-2026-005-Upload-Demo.pdf",
    mimeType: "application/pdf",
    invoiceNumber: "CR-2026-005",
    invoiceDate: "2026-12-02",
    dueDate: "2026-12-12",
    customerNameHint: "Deccan Soft",
    customerPhone: "+91 40 4002 2002",
    customerEmail: "travel@deccansoft.example",
    customerGstin: "36AABCD2002A1Z2",
    billingAddress: "Cyber Towers B2, Hyderabad 500081",
    vehicleRegistrationHint: "TS09 GN 1005",
    bookingCodeHint: "BK-",
    rentalStart: "2026-12-01",
    rentalEnd: "2026-12-04",
    rentalCharges: 18000,
    additionalCharges: 1500,
    discountAmount: 500,
    taxableAmount: 19000,
    cgst: 1710,
    sgst: 1710,
    igst: 0,
    uncertainFields: ["customerGstin", "bookingCode"],
  },
];

function field<T>(value: T, confidence: number, uncertain = false): ExtractedField<T> {
  return {
    value,
    confidence,
    reviewStatus: uncertain ? "Unreviewed" : "Accepted",
    uncertain: uncertain || undefined,
  };
}

export function getCustomerSample(id: string): CustomerSampleSpec | undefined {
  return CUSTOMER_SAMPLE_INVOICES.find((s) => s.id === id);
}

export function resolveCustomerSampleFromFileName(name: string): CustomerSampleId | null {
  const lower = name.toLowerCase();
  for (const s of CUSTOMER_SAMPLE_INVOICES) {
    if (lower.includes(s.invoiceNumber.toLowerCase()) || lower.includes(s.id)) return s.id;
  }
  if (lower.includes("cr-2026-001") || lower.includes("abc")) return "cust-inv-001";
  if (lower.includes("cr-2026-005") || lower.includes("upload")) return "cust-inv-005";
  return null;
}

export function buildCustomerExtractionActivity(
  action: string,
  actor: string,
  note: string,
  fromStatus?: CustomerInvoiceExtractionStatus,
  toStatus?: CustomerInvoiceExtractionStatus,
): InvoiceExtractionActivity {
  return {
    id: `cxa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    action,
    actor,
    note,
    fromStatus: fromStatus as InvoiceExtractionActivity["fromStatus"],
    toStatus: toStatus as InvoiceExtractionActivity["toStatus"],
  };
}

export function emptyCustomerExtractionFields(): Pick<
  CustomerInvoiceExtraction,
  | "invoiceNumber"
  | "invoiceDate"
  | "dueDate"
  | "customerName"
  | "customerPhone"
  | "customerEmail"
  | "customerGstin"
  | "billingAddress"
  | "vehicleRegistration"
  | "bookingCode"
  | "rentalStart"
  | "rentalEnd"
  | "rentalCharges"
  | "additionalCharges"
  | "discountAmount"
  | "taxableAmount"
  | "cgst"
  | "sgst"
  | "igst"
  | "invoiceTotal"
> {
  const z = <T>(v: T) => field(v, 0, true);
  return {
    invoiceNumber: z(""),
    invoiceDate: z(""),
    dueDate: z(""),
    customerName: z(""),
    customerPhone: z(""),
    customerEmail: z(""),
    customerGstin: z(""),
    billingAddress: z(""),
    vehicleRegistration: z(""),
    bookingCode: z(""),
    rentalStart: z(""),
    rentalEnd: z(""),
    rentalCharges: z(0),
    additionalCharges: z(0),
    discountAmount: z(0),
    taxableAmount: z(0),
    cgst: z(0),
    sgst: z(0),
    igst: z(0),
    invoiceTotal: z(0),
  };
}

export function simulateCustomerExtraction(sample: CustomerSampleSpec): ReturnType<typeof emptyCustomerExtractionFields> {
  const uncertain = new Set(sample.uncertainFields ?? []);
  const total = round2(sample.taxableAmount + sample.cgst + sample.sgst + sample.igst);
  const conf = (key: string, base = 0.94) => (uncertain.has(key) ? 0.72 : base);
  return {
    invoiceNumber: field(sample.invoiceNumber, conf("invoiceNumber", 0.97)),
    invoiceDate: field(sample.invoiceDate, conf("invoiceDate")),
    dueDate: field(sample.dueDate, conf("dueDate")),
    customerName: field(sample.customerNameHint, conf("customerName", 0.91)),
    customerPhone: field(sample.customerPhone, conf("customerPhone", 0.88)),
    customerEmail: field(sample.customerEmail, conf("customerEmail", 0.88)),
    customerGstin: field(sample.customerGstin, conf("customerGstin", 0.85), uncertain.has("customerGstin")),
    billingAddress: field(sample.billingAddress, conf("billingAddress", 0.9)),
    vehicleRegistration: field(
      sample.vehicleRegistrationHint,
      conf("vehicleRegistration", 0.86),
      uncertain.has("vehicleRegistration"),
    ),
    bookingCode: field(sample.bookingCodeHint, conf("bookingCode", 0.7), uncertain.has("bookingCode")),
    rentalStart: field(sample.rentalStart, conf("rentalStart")),
    rentalEnd: field(sample.rentalEnd, conf("rentalEnd")),
    rentalCharges: field(sample.rentalCharges, conf("rentalCharges")),
    additionalCharges: field(sample.additionalCharges, conf("additionalCharges")),
    discountAmount: field(sample.discountAmount, conf("discountAmount")),
    taxableAmount: field(sample.taxableAmount, conf("taxableAmount")),
    cgst: field(sample.cgst, conf("cgst")),
    sgst: field(sample.sgst, conf("sgst")),
    igst: field(sample.igst, conf("igst")),
    invoiceTotal: field(total, conf("invoiceTotal", 0.96)),
  };
}

export function matchCustomerEntities(
  snap: CarRentalStoreSnapshot,
  extracted: {
    customerName: string;
    vehicleRegistration: string;
    bookingCode: string;
  },
): {
  customer: Customer | null;
  vehicle: Vehicle | null;
  booking: Booking | null;
  agreementId: string | null;
  conflicts: string[];
} {
  const conflicts: string[] = [];
  const customers = snap.customers ?? [];
  const vehicles = snap.vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  const bookings = snap.bookings ?? [];

  const nameNeedle = extracted.customerName.trim().toLowerCase();
  const customer =
    customers.find((c) => c.name.toLowerCase().includes(nameNeedle) || nameNeedle.includes(c.name.toLowerCase().slice(0, 6))) ??
    null;
  if (!customer && nameNeedle) conflicts.push("Customer name not matched to register");

  const reg = extracted.vehicleRegistration.trim().toUpperCase().replace(/\s+/g, " ");
  const vehicle =
    vehicles.find((v) => v.registrationNumber.toUpperCase().replace(/\s+/g, " ") === reg) ??
    vehicles.find((v) => v.registrationNumber.toUpperCase().includes(reg.replace(/\s/g, "").slice(-4))) ??
    null;
  if (!vehicle && reg) conflicts.push("Vehicle registration not matched");

  let booking: Booking | null = null;
  const bk = extracted.bookingCode.trim().toUpperCase();
  if (bk.length > 3) {
    booking = bookings.find((b) => b.code.toUpperCase().includes(bk) || bk.includes(b.code.toUpperCase())) ?? null;
  }
  if (!booking && customer && vehicle) {
    booking =
      bookings.find((b) => b.customerId === customer.id && b.vehicleId === vehicle.id) ??
      bookings.find((b) => b.vehicleId === vehicle.id) ??
      null;
  }
  if (!booking) conflicts.push("Booking reference not matched — select manually");

  const agreementId =
    (snap.rentalAgreements ?? []).find((a) => booking && a.bookingId === booking.id)?.id ?? null;

  return { customer, vehicle, booking, agreementId, conflicts };
}

export function validateCustomerExtractionBeforeApprove(rec: CustomerInvoiceExtraction): {
  ok: true;
} | { ok: false; error: string } {
  if (!rec.invoiceNumber.value.trim()) return { ok: false, error: "Invoice number is required." };
  if (!rec.matchedCustomerId) return { ok: false, error: "Match a customer before approval." };
  if (!rec.matchedVehicleId) return { ok: false, error: "Match a vehicle before approval." };
  const gst = validateGstArithmetic({
    taxableAmount: rec.taxableAmount.value,
    cgst: rec.cgst.value,
    sgst: rec.sgst.value,
    igst: rec.igst.value,
    totalAmount: rec.invoiceTotal.value,
  });
  if (!gst.ok) return gst;
  return { ok: true };
}

export function customerExtractionNeedsReview(rec: CustomerInvoiceExtraction): boolean {
  const fields = [
    rec.invoiceNumber,
    rec.customerName,
    rec.vehicleRegistration,
    rec.bookingCode,
    rec.invoiceTotal,
  ];
  return fields.some((f) => f.uncertain || f.confidence < 0.85 || f.reviewStatus === "Unreviewed");
}
