import { DEMO_AS_OF_DATE } from "./booking.ts";
import type {
  Booking,
  BookingStatus,
  CarRentalStoreSnapshot,
  CurrencyCode,
  Customer,
  CustomerRentalAgreement,
  CustomerRentalAgreementActivity,
  CustomerRentalAgreementStatus,
  CustomerRentalApprovalStatus,
  Vehicle,
} from "./types.ts";

export const ELIGIBLE_BOOKING_STATUSES: BookingStatus[] = ["Confirmed", "Reserved", "Active"];

const BLOCKING_AGREEMENT_STATUSES: CustomerRentalAgreementStatus[] = [
  "Draft",
  "PendingApproval",
  "Approved",
  "Active",
];

export const DEFAULT_COMPANY = {
  companyLegalName: "Gnanova Fleet Services (Demo)",
  companyAddress: "Gnanova Pro · Hyderabad Demo Workspace · India",
  companyPhone: "+91 40 4000 1000",
  companyEmail: "fleet.demo@gnanova.example",
};

export const DEMO_LEGAL_DISCLAIMER =
  "Demo template only — sample commercial terms for product demonstration. Not legal advice and not a legally executed agreement. Requires legal review before any real-world use.";

export function defaultMileageAllowance(): string {
  return "200 km/day inclusive. Excess mileage charged at the prevailing excess-km rate stated on the booking confirmation.";
}

export function defaultFuelPolicy(): string {
  return "Full-to-full fuel policy. Vehicle is handed over with a full tank and must be returned with a full tank unless otherwise agreed in writing.";
}

export function defaultDepositTerms(): string {
  return "Refundable security deposit as stated on the booking. Deposit is held against damage, excess mileage, fuel shortfall and late-return charges. Refunds are processed after vehicle inspection (demo — no payment posting).";
}

export function defaultLateReturnTerms(): string {
  return "Late returns beyond the agreed end date/time may attract additional daily charges and inconvenience fees. Same-day turnaround windows remain subject to fleet availability.";
}

export function defaultDamageTerms(): string {
  return "The customer is responsible for damage beyond fair wear and tear, including accident-related costs not covered by applicable insurance. Accidents must be reported to the operator immediately.";
}

export function defaultInsuranceTerms(): string {
  return "Vehicle carries operator insurance as configured for the demo fleet. Customer liability, deductibles and exclusions follow the policy schedule. This demo does not verify live policy documents.";
}

export function defaultCancellationTerms(): string {
  return "Cancellations before the rental start may forfeit part or all of the booking advance per commercial policy. Mid-hire cancellations do not automatically entitle the customer to a pro-rata refund in this demo.";
}

export function defaultAdditionalTerms(): string {
  return "Vehicle may only be driven by the named customer or approved additional drivers. Tolls, parking, traffic fines and interstate permit fees are payable by the customer unless expressly included.";
}

export function isEligibleBookingStatus(status: BookingStatus): boolean {
  return ELIGIBLE_BOOKING_STATUSES.includes(status);
}

export function hasBlockingAgreementForBooking(
  agreements: CustomerRentalAgreement[],
  bookingId: string,
  excludeId?: string,
): boolean {
  return agreements.some(
    (a) =>
      a.bookingId === bookingId &&
      (!excludeId || a.id !== excludeId) &&
      BLOCKING_AGREEMENT_STATUSES.includes(a.status),
  );
}

export function validateAgreementDates(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) return "Agreement start and end dates are required.";
  if (endDate < startDate) return "Agreement end date must be on or after start date.";
  return null;
}

export function deriveAgreementStatusForAsOf(
  status: CustomerRentalAgreementStatus,
  startDate: string,
  endDate: string,
  asOf: string = DEMO_AS_OF_DATE,
): CustomerRentalAgreementStatus {
  if (status === "Cancelled" || status === "Rejected" || status === "Completed" || status === "Draft" || status === "PendingApproval") {
    return status;
  }
  if (status === "Approved" || status === "Active" || status === "Expired") {
    if (endDate < asOf) return "Expired";
    if (startDate <= asOf && endDate >= asOf) return "Active";
    if (startDate > asOf) return "Approved";
  }
  return status;
}

export function buildActivity(
  action: string,
  actor: string,
  note: string,
  fromStatus?: CustomerRentalAgreementStatus,
  toStatus?: CustomerRentalAgreementStatus,
): CustomerRentalAgreementActivity {
  return {
    id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    action,
    actor,
    note,
    fromStatus,
    toStatus,
  };
}

export function formatCustomerAddress(c: Customer): string {
  return [c.addressLine1, c.addressLine2, c.city, c.state, c.postalCode, c.country]
    .filter(Boolean)
    .join(", ");
}

export function formatVehicleLabel(v: Vehicle): string {
  return `${v.code} · ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ""} (${v.year})`;
}

export type AgreementDraftInput = {
  bookingId: string;
  customerId: string;
  vehicleId: string;
  startDate: string;
  endDate: string;
  rentalRate: number;
  totalRentalAmount: number;
  rentalDurationDays: number;
  currency: CurrencyCode;
  mileageAllowance?: string;
  fuelPolicy?: string;
  depositTerms?: string;
  lateReturnTerms?: string;
  damageTerms?: string;
  insuranceTerms?: string;
  cancellationTerms?: string;
  additionalTerms?: string;
  companyLegalName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  customerSnapshotName?: string;
  customerSnapshotPhone?: string;
  customerSnapshotEmail?: string;
  customerSnapshotAddress?: string;
  vehicleSnapshotLabel?: string;
  vehicleSnapshotRegistration?: string;
};

export function validateCreateFromBooking(
  snap: CarRentalStoreSnapshot,
  bookingId: string,
): { ok: true; booking: Booking; customer: Customer; vehicle: Vehicle } | { ok: false; error: string } {
  const booking = (snap.bookings ?? []).find((b) => b.id === bookingId);
  if (!booking) return { ok: false, error: "Booking not found." };
  if (!isEligibleBookingStatus(booking.status)) {
    return {
      ok: false,
      error: `Booking ${booking.code} is ${booking.status} and is not eligible for agreement creation.`,
    };
  }
  if (hasBlockingAgreementForBooking(snap.rentalAgreements ?? [], bookingId)) {
    return {
      ok: false,
      error: `An open agreement already exists for booking ${booking.code}.`,
    };
  }
  const customer = (snap.customers ?? []).find((c) => c.id === booking.customerId);
  if (!customer) return { ok: false, error: "Booking customer not found." };
  if (customer.status === "Blocked") return { ok: false, error: "Customer is blocked." };
  const vehicle = snap.vehicles.find((v) => v.id === booking.vehicleId);
  if (!vehicle) return { ok: false, error: "Booking vehicle not found." };
  if (vehicle.ownershipType !== "CompanyOwned") {
    return { ok: false, error: "Agreements are limited to company-owned fleet vehicles in this demo." };
  }
  return { ok: true, booking, customer, vehicle };
}

export function populateAgreementFromBooking(
  booking: Booking,
  customer: Customer,
  vehicle: Vehicle,
): AgreementDraftInput {
  return {
    bookingId: booking.id,
    customerId: customer.id,
    vehicleId: vehicle.id,
    startDate: booking.startDate,
    endDate: booking.endDate,
    rentalRate: booking.dailyRate,
    totalRentalAmount: booking.totalAmount,
    rentalDurationDays: booking.days,
    currency: booking.currency,
    mileageAllowance: defaultMileageAllowance(),
    fuelPolicy: defaultFuelPolicy(),
    depositTerms: defaultDepositTerms(),
    lateReturnTerms: defaultLateReturnTerms(),
    damageTerms: defaultDamageTerms(),
    insuranceTerms: defaultInsuranceTerms(),
    cancellationTerms: defaultCancellationTerms(),
    additionalTerms: defaultAdditionalTerms(),
    ...DEFAULT_COMPANY,
    customerSnapshotName: customer.name,
    customerSnapshotPhone: customer.phone,
    customerSnapshotEmail: customer.email,
    customerSnapshotAddress: formatCustomerAddress(customer),
    vehicleSnapshotLabel: formatVehicleLabel(vehicle),
    vehicleSnapshotRegistration: vehicle.registrationNumber,
  };
}

export function validateAgreementUpsert(
  snap: CarRentalStoreSnapshot,
  input: AgreementDraftInput & { id?: string },
): string | null {
  const dateErr = validateAgreementDates(input.startDate, input.endDate);
  if (dateErr) return dateErr;
  if (!input.bookingId) return "Booking is required.";
  if (input.rentalRate < 0 || input.totalRentalAmount < 0) return "Rental amounts cannot be negative.";
  if (input.rentalDurationDays < 1) return "Rental duration must be at least 1 day.";

  const booking = (snap.bookings ?? []).find((b) => b.id === input.bookingId);
  if (!booking) return "Booking not found.";
  if (!input.id && !isEligibleBookingStatus(booking.status)) {
    return `Booking ${booking.code} is not eligible for agreement creation.`;
  }
  if (input.customerId !== booking.customerId) {
    return "Customer must match the linked booking.";
  }
  if (input.vehicleId !== booking.vehicleId) {
    return "Vehicle must match the linked booking.";
  }
  if (input.startDate !== booking.startDate || input.endDate !== booking.endDate) {
    return "Agreement dates must match the booking period in this demo (no amendment workflow).";
  }
  if (hasBlockingAgreementForBooking(snap.rentalAgreements ?? [], input.bookingId, input.id)) {
    return `An open agreement already exists for booking ${booking.code}.`;
  }
  return null;
}

export function canEditAgreement(status: CustomerRentalAgreementStatus): boolean {
  return status === "Draft" || status === "Rejected";
}

export function canSubmitForApproval(status: CustomerRentalAgreementStatus): boolean {
  return status === "Draft" || status === "Rejected";
}

export function canApproveOrReject(status: CustomerRentalAgreementStatus): boolean {
  return status === "PendingApproval";
}

export function nextStatusAfterApproval(
  startDate: string,
  endDate: string,
  asOf: string = DEMO_AS_OF_DATE,
): CustomerRentalAgreementStatus {
  return deriveAgreementStatusForAsOf("Approved", startDate, endDate, asOf);
}

export function agreementApprovalLabel(status: CustomerRentalApprovalStatus): string {
  return status;
}
