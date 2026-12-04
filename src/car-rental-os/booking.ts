import type {
  Booking,
  BookingStatus,
  CarRentalStoreSnapshot,
  Vehicle,
  VehicleStatus,
} from "./types";

/** Presentation “today” for vehicle status derivation and demo narrative. */
export const DEMO_AS_OF_DATE = "2026-12-04";
/** Default booking calendar / form month. */
export const DEMO_BOOKING_MONTH = "2026-12";

const BLOCKING: BookingStatus[] = ["Confirmed", "Reserved", "Active"];

/** Inclusive calendar-day overlap (YYYY-MM-DD). End equals start of another is allowed (same-day turnaround). */
export function datesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA < endB && startB < endA;
}

export function isBlockingBooking(status: BookingStatus): boolean {
  return BLOCKING.includes(status);
}

export function validateBookingDates(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) return "Start and end dates are required.";
  if (endDate < startDate) return "End date must be on or after start date.";
  return null;
}

export function findOverlappingBookings(
  bookings: Booking[],
  vehicleId: string,
  startDate: string,
  endDate: string,
  excludeId?: string,
): Booking[] {
  return bookings.filter((b) => {
    if (b.vehicleId !== vehicleId) return false;
    if (excludeId && b.id === excludeId) return false;
    if (!isBlockingBooking(b.status)) return false;
    return datesOverlap(startDate, endDate, b.startDate, b.endDate);
  });
}

export function rentalDays(startDate: string, endDate: string): number {
  const a = Date.parse(`${startDate}T00:00:00Z`);
  const b = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.round((b - a) / 86_400_000) + 1;
}

export function computeBookingPrice(
  dailyRate: number,
  startDate: string,
  endDate: string,
): { days: number; total: number } {
  const days = rentalDays(startDate, endDate);
  return { days, total: Math.round(dailyRate * days * 100) / 100 };
}

/** Derive vehicle operational status from blocking bookings + maintenance flag. */
export function deriveVehicleStatusFromBookings(
  vehicle: Vehicle,
  bookings: Booking[],
  asOf: string = DEMO_AS_OF_DATE,
): VehicleStatus {
  if (vehicle.status === "Inactive") return "Inactive";
  if (vehicle.status === "Maintenance") return "Maintenance";
  const active = bookings.filter(
    (b) =>
      b.vehicleId === vehicle.id &&
      isBlockingBooking(b.status) &&
      b.startDate <= asOf &&
      b.endDate >= asOf,
  );
  if (active.some((b) => b.status === "Active")) return "OnRent";
  if (active.some((b) => b.status === "Reserved" || b.status === "Confirmed")) return "Reserved";
  return "Available";
}

export function bookingsForMonth(bookings: Booking[], year: number, month: number): Booking[] {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
  return bookings.filter(
    (b) => b.status !== "Cancelled" && datesOverlap(b.startDate, b.endDate, start, end),
  );
}

/** Pure validation used by the store — kept here so Node tests can import without the store graph. */
export function validateBookingUpsert(
  snap: CarRentalStoreSnapshot,
  input: {
    id?: string;
    customerId: string;
    vehicleId: string;
    startDate: string;
    endDate: string;
    status: BookingStatus;
  },
): string | null {
  const dateErr = validateBookingDates(input.startDate, input.endDate);
  if (dateErr) return dateErr;
  const vehicle = snap.vehicles.find((v) => v.id === input.vehicleId);
  if (!vehicle) return "Vehicle not found.";
  if (vehicle.ownershipType !== "CompanyOwned") {
    return "Bookings are limited to company-owned fleet vehicles in this demo.";
  }
  if (vehicle.status === "Inactive") return "Vehicle is inactive.";
  if (vehicle.status === "Maintenance" && input.status !== "Cancelled" && input.status !== "Draft") {
    return "Vehicle is in maintenance and cannot be booked.";
  }
  const customer = (snap.customers ?? []).find((c) => c.id === input.customerId);
  if (!customer) return "Customer not found.";
  if (customer.status === "Blocked") return "Customer is blocked.";
  if (input.status !== "Cancelled" && input.status !== "Draft" && input.status !== "Completed") {
    const overlaps = findOverlappingBookings(
      snap.bookings ?? [],
      input.vehicleId,
      input.startDate,
      input.endDate,
      input.id,
    );
    if (overlaps.length) {
      return `Overlapping booking conflict with ${overlaps.map((o) => o.code).join(", ")}.`;
    }
  }
  return null;
}
