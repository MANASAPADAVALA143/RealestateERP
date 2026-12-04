/** Phase F — rental billing, AR, collections helpers (December 2026 demo period). */

import type {
  CarRentalStoreSnapshot,
  CustomerPayment,
  PaymentAllocation,
  RentalInvoice,
  RentalInvoiceStatus,
} from "./types.ts";

/** Billing/collections demo period — separate from March P&L baseline. */
export const PHASE_F_BILLING_PERIOD = "2026-12";
/** Ageing / overdue as-of date (aligned with booking demo as-of). */
export const PHASE_F_AS_OF_DATE = "2026-12-04";

export type AgeingBucket = "NotYetDue" | "1-30" | "31-60" | "61-90" | "90+";

export type CollectionStatus =
  | "NotDue"
  | "DueToday"
  | "PartiallyPaid"
  | "Overdue"
  | "FullyPaid"
  | "Cancelled";

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function allocatedToInvoice(
  invoiceId: string,
  allocations: PaymentAllocation[],
  payments: CustomerPayment[],
): number {
  const paymentById = new Map(payments.map((p) => [p.id, p]));
  return round2(
    allocations
      .filter((a) => a.invoiceId === invoiceId)
      .filter((a) => {
        const p = paymentById.get(a.paymentId);
        return p && p.status !== "Reversed";
      })
      .reduce((s, a) => s + a.amount, 0),
  );
}

export function invoiceOutstanding(
  invoice: RentalInvoice,
  allocations: PaymentAllocation[],
  payments: CustomerPayment[],
): number {
  if (invoice.status === "Cancelled" || invoice.status === "Draft") return 0;
  const received = allocatedToInvoice(invoice.id, allocations, payments);
  const credits = invoice.creditAdjustments ?? 0;
  return round2(Math.max(0, invoice.totalAmount - received - credits));
}

export function deriveInvoicePaymentFields(
  invoice: RentalInvoice,
  allocations: PaymentAllocation[],
  payments: CustomerPayment[],
  asOf: string = PHASE_F_AS_OF_DATE,
): {
  amountReceived: number;
  outstanding: number;
  collectionStatus: CollectionStatus;
  daysOverdue: number;
  ageingBucket: AgeingBucket;
  lifecycleStatus: RentalInvoiceStatus;
} {
  const amountReceived = allocatedToInvoice(invoice.id, allocations, payments);
  const outstanding = invoiceOutstanding(invoice, allocations, payments);

  if (invoice.status === "Cancelled") {
    return {
      amountReceived,
      outstanding: 0,
      collectionStatus: "Cancelled",
      daysOverdue: 0,
      ageingBucket: "NotYetDue",
      lifecycleStatus: "Cancelled",
    };
  }
  if (invoice.status === "Draft" || invoice.status === "PendingReview") {
    return {
      amountReceived,
      outstanding: 0,
      collectionStatus: "NotDue",
      daysOverdue: 0,
      ageingBucket: "NotYetDue",
      lifecycleStatus: invoice.status,
    };
  }

  let lifecycleStatus: RentalInvoiceStatus = invoice.status;
  let collectionStatus: CollectionStatus = "NotDue";

  if (outstanding <= 0.009 && amountReceived > 0) {
    lifecycleStatus = "Paid";
    collectionStatus = "FullyPaid";
  } else if (amountReceived > 0 && outstanding > 0) {
    lifecycleStatus = "PartiallyPaid";
    collectionStatus = "PartiallyPaid";
  } else if (invoice.dueDate < asOf) {
    lifecycleStatus = invoice.status === "Issued" || invoice.status === "Approved" || invoice.status === "Overdue"
      ? "Overdue"
      : invoice.status;
    collectionStatus = "Overdue";
  } else if (invoice.dueDate === asOf) {
    collectionStatus = "DueToday";
    lifecycleStatus = invoice.status === "Approved" ? "Issued" : invoice.status;
  } else {
    collectionStatus = "NotDue";
  }

  const daysOverdue =
    collectionStatus === "Overdue" || (outstanding > 0 && invoice.dueDate < asOf)
      ? Math.max(0, daysBetween(invoice.dueDate, asOf))
      : 0;

  let ageingBucket: AgeingBucket = "NotYetDue";
  if (outstanding <= 0) ageingBucket = "NotYetDue";
  else if (invoice.dueDate >= asOf) ageingBucket = "NotYetDue";
  else if (daysOverdue <= 30) ageingBucket = "1-30";
  else if (daysOverdue <= 60) ageingBucket = "31-60";
  else if (daysOverdue <= 90) ageingBucket = "61-90";
  else ageingBucket = "90+";

  return { amountReceived, outstanding, collectionStatus, daysOverdue, ageingBucket, lifecycleStatus };
}

export interface PhaseFBillingKpis {
  period: string;
  asOf: string;
  invoiceCount: number;
  totalInvoiced: number;
  totalCollected: number;
  totalOutstanding: number;
  overdueOutstanding: number;
  partiallyPaidCount: number;
  fullyPaidCount: number;
  overdueCount: number;
  collectionRate: number; // 0–100
  ageing: Record<AgeingBucket, number>;
  currency: "INR";
}

/** KPIs derived only from Phase F rental invoices + payments (not March income). */
export function computePhaseFBillingKpis(
  snap: CarRentalStoreSnapshot,
  asOf: string = PHASE_F_AS_OF_DATE,
): PhaseFBillingKpis {
  const invoices = (snap.rentalInvoices ?? []).filter(
    (i) => i.status !== "Cancelled" && i.status !== "Draft",
  );
  const payments = snap.customerPayments ?? [];
  const allocations = snap.paymentAllocations ?? [];

  const ageing: Record<AgeingBucket, number> = {
    NotYetDue: 0,
    "1-30": 0,
    "31-60": 0,
    "61-90": 0,
    "90+": 0,
  };

  let totalInvoiced = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let overdueOutstanding = 0;
  let partiallyPaidCount = 0;
  let fullyPaidCount = 0;
  let overdueCount = 0;

  for (const inv of invoices) {
    if (inv.status === "PendingReview") continue;
    const d = deriveInvoicePaymentFields(inv, allocations, payments, asOf);
    totalInvoiced = round2(totalInvoiced + inv.totalAmount);
    totalCollected = round2(totalCollected + d.amountReceived);
    totalOutstanding = round2(totalOutstanding + d.outstanding);
    ageing[d.ageingBucket] = round2(ageing[d.ageingBucket] + d.outstanding);
    if (d.collectionStatus === "PartiallyPaid") partiallyPaidCount += 1;
    if (d.collectionStatus === "FullyPaid") fullyPaidCount += 1;
    if (d.collectionStatus === "Overdue") {
      overdueCount += 1;
      overdueOutstanding = round2(overdueOutstanding + d.outstanding);
    }
  }

  const collectionRate = totalInvoiced > 0 ? round2((totalCollected / totalInvoiced) * 100) : 0;

  return {
    period: PHASE_F_BILLING_PERIOD,
    asOf,
    invoiceCount: invoices.filter((i) => i.status !== "PendingReview").length,
    totalInvoiced,
    totalCollected,
    totalOutstanding,
    overdueOutstanding,
    partiallyPaidCount,
    fullyPaidCount,
    overdueCount,
    collectionRate,
    ageing,
    currency: "INR",
  };
}

export function validateGstArithmetic(input: {
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalAmount: number;
}): { ok: true } | { ok: false; error: string } {
  const sum = round2(input.taxableAmount + input.cgst + input.sgst + input.igst);
  if (Math.abs(sum - round2(input.totalAmount)) > 0.05) {
    return {
      ok: false,
      error: `Invoice arithmetic mismatch: taxable+tax=${sum} vs total=${round2(input.totalAmount)}`,
    };
  }
  return { ok: true };
}
