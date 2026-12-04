/** Phase F December 2026 seed — billing/collections only (does not touch March income). */

import { PHASE_F_BILLING_PERIOD } from "./billing.ts";
import { CUSTOMER_SAMPLE_INVOICES, simulateCustomerExtraction } from "./customer-invoice-extraction.ts";
import { DEFAULT_NOTIFICATION_TEMPLATES } from "./notifications.ts";
import type {
  Booking,
  CollectionAgentInvestigation,
  Customer,
  CustomerInvoiceExtraction,
  CustomerPayment,
  CustomerNotification,
  PaymentAllocation,
  RentalInvoice,
  Vehicle,
} from "./types.ts";

const now = "2026-12-04T09:00:00.000Z";

function pad(n: number, w = 3) {
  return String(n).padStart(w, "0");
}

function pickCustomer(customers: Customer[], needle: string): Customer {
  const n = needle.toLowerCase();
  return (
    customers.find((c) => c.name.toLowerCase().includes(n)) ??
    customers[0]
  );
}

function pickVehicle(vehicles: Vehicle[], regHint: string): Vehicle {
  const company = vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  const hint = regHint.toUpperCase().replace(/\s+/g, "");
  return (
    company.find((v) => v.registrationNumber.toUpperCase().replace(/\s+/g, "") === hint) ??
    company.find((v) => v.registrationNumber.toUpperCase().includes(hint.slice(-4))) ??
    company[0]
  );
}

function pickBooking(
  bookings: Booking[],
  customerId: string,
  vehicleId: string,
): Booking | null {
  return (
    bookings.find((b) => b.customerId === customerId && b.vehicleId === vehicleId) ??
    bookings.find((b) => b.customerId === customerId) ??
    bookings.find((b) => b.vehicleId === vehicleId) ??
    null
  );
}

export function buildPhaseFSeed(input: {
  workspaceId: string;
  customers: Customer[];
  vehicles: Vehicle[];
  bookings: Booking[];
}): {
  rentalInvoices: RentalInvoice[];
  customerPayments: CustomerPayment[];
  paymentAllocations: PaymentAllocation[];
  customerNotifications: CustomerNotification[];
  notificationTemplates: typeof DEFAULT_NOTIFICATION_TEMPLATES;
  customerInvoiceExtractions: CustomerInvoiceExtraction[];
  collectionInvestigations: CollectionAgentInvestigation[];
} {
  const { workspaceId, customers, vehicles, bookings } = input;

  const specs = [
    {
      sampleId: "cust-inv-001" as const,
      status: "PartiallyPaid" as const,
      payments: [20000],
    },
    {
      sampleId: "cust-inv-002" as const,
      status: "Paid" as const,
      payments: [53100],
    },
    {
      sampleId: "cust-inv-003" as const,
      status: "Overdue" as const,
      payments: [] as number[],
    },
    {
      sampleId: "cust-inv-004" as const,
      status: "PartiallyPaid" as const,
      payments: [10000, 8000],
    },
  ];

  const rentalInvoices: RentalInvoice[] = [];
  const customerPayments: CustomerPayment[] = [];
  const paymentAllocations: PaymentAllocation[] = [];
  const customerNotifications: CustomerNotification[] = [];
  let paySeq = 1;
  let allocSeq = 1;
  let notifSeq = 1;

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const sample = CUSTOMER_SAMPLE_INVOICES.find((s) => s.id === spec.sampleId)!;
    const customer = pickCustomer(customers, sample.customerNameHint);
    const vehicle = pickVehicle(vehicles, sample.vehicleRegistrationHint);
    const booking = pickBooking(bookings, customer.id, vehicle.id);
    const total = Math.round((sample.taxableAmount + sample.cgst + sample.sgst + sample.igst) * 100) / 100;
    const invoiceId = `rinv-${pad(i + 1)}`;

    const invoice: RentalInvoice = {
      id: invoiceId,
      workspaceId,
      invoiceNumber: sample.invoiceNumber,
      invoiceDate: sample.invoiceDate,
      dueDate: sample.dueDate,
      billingPeriod: PHASE_F_BILLING_PERIOD,
      customerId: customer.id,
      customerName: customer.name,
      customerGstin: sample.customerGstin || customer.taxId || "",
      billingAddress: sample.billingAddress || `${customer.addressLine1}, ${customer.city}`,
      vehicleId: vehicle.id,
      vehicleRegistration: vehicle.registrationNumber,
      vehicleLabel: `${vehicle.make} ${vehicle.model}`,
      bookingId: booking?.id ?? null,
      bookingCode: booking?.code ?? "",
      agreementId: null,
      rentalStart: sample.rentalStart,
      rentalEnd: sample.rentalEnd,
      lineItems: [
        {
          id: `rli-${pad(i + 1)}-1`,
          type: "Rental",
          description: "Rental charges",
          quantity: 1,
          unitRate: sample.rentalCharges,
          amount: sample.rentalCharges,
        },
        ...(sample.additionalCharges
          ? [
              {
                id: `rli-${pad(i + 1)}-2`,
                type: "Other" as const,
                description: "Additional charges",
                quantity: 1,
                unitRate: sample.additionalCharges,
                amount: sample.additionalCharges,
              },
            ]
          : []),
      ],
      rentalCharges: sample.rentalCharges,
      additionalCharges: sample.additionalCharges,
      discountAmount: sample.discountAmount,
      taxableAmount: sample.taxableAmount,
      cgst: sample.cgst,
      sgst: sample.sgst,
      igst: sample.igst,
      totalAmount: total,
      creditAdjustments: 0,
      currency: "INR",
      paymentTerms: "Net 10 days",
      status: spec.status,
      source: "Manual",
      sourceExtractionId: null,
      documentBlobKey: null,
      notes: "Phase F December 2026 demo seed",
      reviewedBy: "Demo reviewer",
      approvedBy: "Demo approver",
      approvedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    rentalInvoices.push(invoice);

    let allocated = 0;
    for (const amt of spec.payments) {
      const paymentId = `cpay-${pad(paySeq++)}`;
      customerPayments.push({
        id: paymentId,
        workspaceId,
        receiptNumber: `RCT-2026-${pad(paySeq + 100)}`,
        customerId: customer.id,
        customerName: customer.name,
        paymentDate: i === 1 ? "2026-11-28" : i === 3 ? "2026-12-01" : "2026-12-03",
        amount: amt,
        currency: "INR",
        method: i % 2 === 0 ? "UPI" : "BankTransfer",
        reference: `UTR${900000 + paySeq}`,
        remarks: "Phase F seed receipt",
        status: "Posted",
        createdAt: now,
      });
      paymentAllocations.push({
        id: `alloc-${pad(allocSeq++)}`,
        workspaceId,
        paymentId,
        invoiceId,
        amount: amt,
        createdAt: now,
      });
      allocated += amt;
    }

    const outstanding = Math.round((total - allocated) * 100) / 100;
    customerNotifications.push({
      id: `cnotif-${pad(notifSeq++)}`,
      workspaceId,
      eventType: "InvoiceIssued",
      channel: "WhatsApp",
      customerId: customer.id,
      customerName: customer.name,
      recipient: customer.phone || sample.customerPhone,
      invoiceId,
      invoiceNumber: invoice.invoiceNumber,
      bookingId: booking?.id ?? null,
      subject: `Rental invoice ${invoice.invoiceNumber}`,
      body: `Dear ${customer.name},\n\nYour rental invoice ${invoice.invoiceNumber} for ₹${total.toLocaleString("en-IN")} has been generated.\nDue date: ${invoice.dueDate}\n\nThank you, Gnanova Car Rental.`,
      status: "SentSimulated",
      retryCount: 0,
      errorDetails: "",
      dedupeKey: `InvoiceIssued|${customer.id}|${invoiceId}|issued`,
      createdAt: now,
      sentAt: now,
    });

    if (outstanding > 0 && invoice.dueDate < "2026-12-04") {
      customerNotifications.push({
        id: `cnotif-${pad(notifSeq++)}`,
        workspaceId,
        eventType: "Overdue",
        channel: "Email",
        customerId: customer.id,
        customerName: customer.name,
        recipient: customer.email || sample.customerEmail,
        invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        bookingId: booking?.id ?? null,
        subject: `Overdue — ${invoice.invoiceNumber}`,
        body: `Dear ${customer.name},\n\n₹${outstanding.toLocaleString("en-IN")} remains outstanding against ${invoice.invoiceNumber}.\n\nThank you, Gnanova Car Rental.`,
        status: "SentSimulated",
        retryCount: 0,
        errorDetails: "",
        dedupeKey: `Overdue|${customer.id}|${invoiceId}|2026-12-04`,
        createdAt: now,
        sentAt: now,
      });
    }
  }

  // Extraction queue sample (not yet approved) — for upload demo path
  const uploadSample = CUSTOMER_SAMPLE_INVOICES.find((s) => s.id === "cust-inv-005")!;
  const fields = simulateCustomerExtraction(uploadSample);
  const uploadCustomer = pickCustomer(customers, uploadSample.customerNameHint);
  const uploadVehicle = pickVehicle(vehicles, uploadSample.vehicleRegistrationHint);
  const uploadBooking = pickBooking(bookings, uploadCustomer.id, uploadVehicle.id);
  const customerInvoiceExtractions: CustomerInvoiceExtraction[] = [
    {
      id: "ciex-001",
      workspaceId,
      code: "CIX-0001",
      status: "NeedsReview",
      sampleId: uploadSample.id,
      fileName: uploadSample.fileName,
      mimeType: uploadSample.mimeType,
      fileSizeBytes: 120_000,
      blobKey: null,
      ...fields,
      matchedCustomerId: uploadCustomer.id,
      matchedVehicleId: uploadVehicle.id,
      matchedBookingId: uploadBooking?.id ?? null,
      matchedAgreementId: null,
      savedInvoiceId: null,
      currency: "INR",
      activityHistory: [
        {
          id: "ciexa-1",
          at: now,
          action: "Uploaded",
          actor: "Demo user",
          note: "Sample customer invoice loaded",
        },
        {
          id: "ciexa-2",
          at: now,
          action: "Extracted",
          actor: "Simulated extractor",
          note: "Deterministic demo extraction",
        },
      ],
      createdAt: now,
      updatedAt: now,
      extractedAt: now,
      reviewedAt: null,
      approvedAt: null,
    },
  ];

  const overdueInv = rentalInvoices.find((i) => i.status === "Overdue")!;
  const collectionInvestigations: CollectionAgentInvestigation[] = [
    {
      id: "cai-001",
      workspaceId,
      customerId: overdueInv.customerId,
      customerName: overdueInv.customerName,
      invoiceId: overdueInv.id,
      invoiceNumber: overdueInv.invoiceNumber,
      outstanding: overdueInv.totalAmount,
      dueDate: overdueInv.dueDate,
      daysOverdue: Math.round(
        (Date.parse("2026-12-04T00:00:00Z") - Date.parse(`${overdueInv.dueDate}T00:00:00Z`)) / 86_400_000,
      ),
      priority: "High",
      reason: "Invoice unpaid past due date with no allocated receipts",
      evidence: [
        `Invoice ${overdueInv.invoiceNumber} total ₹${overdueInv.totalAmount.toLocaleString("en-IN")}`,
        `Due ${overdueInv.dueDate} · as-of 2026-12-04`,
        "Zero posted receipts allocated",
      ],
      recommendedAction: "Send overdue WhatsApp + email; escalate to finance if unpaid after 7 days",
      draftWhatsApp: `Dear ${overdueInv.customerName},\n\n₹${overdueInv.totalAmount.toLocaleString("en-IN")} remains outstanding against ${overdueInv.invoiceNumber}. Kindly arrange payment.\n\nGnanova Car Rental.`,
      draftEmail: `Subject: Overdue ${overdueInv.invoiceNumber}\n\nDear ${overdueInv.customerName},\n\nPlease clear outstanding ₹${overdueInv.totalAmount.toLocaleString("en-IN")}.\n\nGnanova Car Rental.`,
      confidenceNote: "Rule-based simulated agent — not a live LLM",
      status: "Recommended",
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    rentalInvoices,
    customerPayments,
    paymentAllocations,
    customerNotifications,
    notificationTemplates: DEFAULT_NOTIFICATION_TEMPLATES,
    customerInvoiceExtractions,
    collectionInvestigations,
  };
}
