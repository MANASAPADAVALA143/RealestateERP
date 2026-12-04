/** Phase F — simulated WhatsApp / email notification centre. */

import type {
  CustomerNotification,
  NotificationEventType,
  NotificationTemplate,
  RentalInvoice,
} from "./types.ts";
import { PHASE_F_AS_OF_DATE } from "./billing.ts";

export const NOTIFICATION_SIMULATION_LABEL = "Simulated delivery — Demo Mode (no live WhatsApp/email)";

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: "tpl-invoice-issued-wa",
    eventType: "InvoiceIssued",
    channel: "WhatsApp",
    name: "Invoice issued (WhatsApp)",
    subject: "Rental invoice {{invoice_number}}",
    body: `Dear {{customer_name}},

Your rental invoice {{invoice_number}} for {{invoice_amount}} has been generated.

Vehicle: {{vehicle_number}}
Rental period: {{rental_period}}
Due date: {{due_date}}

Please find the invoice attached.

Thank you,
Gnanova Car Rental.`,
    enabled: true,
  },
  {
    id: "tpl-due-3-email",
    eventType: "DueIn3Days",
    channel: "Email",
    name: "Due in 3 days (Email)",
    subject: "Payment due {{due_date}} — {{invoice_number}}",
    body: `Dear {{customer_name}},

A payment of {{outstanding_amount}} against invoice {{invoice_number}} is due on {{due_date}}.

Kindly arrange payment by the due date.

Thank you,
Gnanova Car Rental.`,
    enabled: true,
  },
  {
    id: "tpl-overdue-wa",
    eventType: "Overdue",
    channel: "WhatsApp",
    name: "Overdue reminder (WhatsApp)",
    subject: "Overdue — {{invoice_number}}",
    body: `Dear {{customer_name}},

Our records indicate that {{outstanding_amount}} remains outstanding against invoice {{invoice_number}}.

Please arrange payment or contact our accounts team.

Thank you,
Gnanova Car Rental.`,
    enabled: true,
  },
  {
    id: "tpl-payment-wa",
    eventType: "PaymentReceived",
    channel: "WhatsApp",
    name: "Payment received (WhatsApp)",
    subject: "Payment received — {{invoice_number}}",
    body: `Dear {{customer_name}},

We have received {{payment_amount}} against invoice {{invoice_number}}.

Outstanding balance: {{outstanding_amount}}.

Thank you.`,
    enabled: true,
  },
  {
    id: "tpl-settled-email",
    eventType: "FullySettled",
    channel: "Email",
    name: "Fully settled (Email)",
    subject: "Invoice {{invoice_number}} settled",
    body: `Dear {{customer_name}},

Invoice {{invoice_number}} has been fully settled.

Thank you for your payment.

Gnanova Car Rental.`,
    enabled: true,
  },
];

export function renderTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}

export function buildTemplateVars(input: {
  customerName: string;
  invoiceNumber: string;
  invoiceAmount: string;
  outstandingAmount: string;
  paymentAmount?: string;
  vehicleNumber: string;
  rentalPeriod: string;
  dueDate: string;
}): Record<string, string> {
  return {
    customer_name: input.customerName,
    invoice_number: input.invoiceNumber,
    invoice_amount: input.invoiceAmount,
    outstanding_amount: input.outstandingAmount,
    payment_amount: input.paymentAmount ?? "",
    vehicle_number: input.vehicleNumber,
    rental_period: input.rentalPeriod,
    due_date: input.dueDate,
  };
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function notificationDedupeKey(
  eventType: NotificationEventType,
  customerId: string,
  invoiceId: string | null,
  windowKey: string,
): string {
  return `${eventType}|${customerId}|${invoiceId ?? "none"}|${windowKey}`;
}

export function invoiceNotificationVars(
  invoice: RentalInvoice,
  outstanding: number,
  paymentAmount?: number,
): Record<string, string> {
  return buildTemplateVars({
    customerName: invoice.customerName,
    invoiceNumber: invoice.invoiceNumber,
    invoiceAmount: formatInr(invoice.totalAmount),
    outstandingAmount: formatInr(outstanding),
    paymentAmount: paymentAmount !== undefined ? formatInr(paymentAmount) : undefined,
    vehicleNumber: invoice.vehicleRegistration,
    rentalPeriod: `${invoice.rentalStart} – ${invoice.rentalEnd}`,
    dueDate: invoice.dueDate,
  });
}

/** Deterministic simulated send: fails only when recipient looks invalid. */
export function simulateDelivery(recipient: string): {
  status: CustomerNotification["status"];
  errorDetails: string;
  sentAt: string | null;
} {
  if (!recipient.trim() || recipient.includes("invalid")) {
    return {
      status: "FailedSimulated",
      errorDetails: "Simulated failure — missing or invalid recipient",
      sentAt: null,
    };
  }
  return {
    status: "SentSimulated",
    errorDetails: "",
    sentAt: new Date().toISOString(),
  };
}

export function dueWindowKey(asOf: string = PHASE_F_AS_OF_DATE): string {
  return asOf;
}
