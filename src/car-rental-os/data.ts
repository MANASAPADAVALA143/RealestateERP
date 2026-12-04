import { buildSeedInvoiceExtractions } from "./invoice-extraction.ts";
import { buildPhaseFSeed } from "./phase-f-seed.ts";
import {
  DEFAULT_COMPANY,
  defaultAdditionalTerms,
  defaultCancellationTerms,
  defaultDamageTerms,
  defaultDepositTerms,
  defaultFuelPolicy,
  defaultInsuranceTerms,
  defaultLateReturnTerms,
  defaultMileageAllowance,
  formatCustomerAddress,
  formatVehicleLabel,
} from "./rental-agreement.ts";
import type {
  Booking,
  CarRentalStoreSnapshot,
  CurrencyCode,
  Customer,
  CustomerRentalAgreement,
  DemoActiveRental,
  DemoDepositHeld,
  DemoReceivable,
  ExpenseCategory,
  FuelType,
  MaintenanceEvent,
  TransmissionType,
  Vehicle,
  VehicleCategory,
  VehicleExpense,
  VehicleIncomeEntry,
  VehicleStatus,
} from "./types";
/** Phase F billing period — separate from March P&L baseline. */
export { PHASE_F_BILLING_PERIOD, PHASE_F_AS_OF_DATE } from "./billing.ts";

function seedBookingPrice(dailyRate: number, startDate: string, endDate: string) {
  const a = Date.parse(`${startDate}T00:00:00Z`);
  const b = Date.parse(`${endDate}T00:00:00Z`);
  const days = Number.isNaN(a) || Number.isNaN(b) || b < a ? 0 : Math.round((b - a) / 86_400_000) + 1;
  return { days, total: Math.round(dailyRate * days * 100) / 100 };
}

const WS = "meridian-ventures";
const now = "2026-03-15T10:00:00.000Z";
/** Frozen demo reporting month — KPIs and seed financials align to this period (Phase B; unchanged). */
export const DEMO_PERIOD = "2026-03";
const PERIOD = DEMO_PERIOD;

const FLEET_SPEC: {
  make: string;
  model: string;
  variant: string;
  category: VehicleCategory;
  fuelType: FuelType;
  transmission: TransmissionType;
  seats: number;
  color: string;
  purchaseValue: number;
}[] = [
  { make: "Toyota", model: "Innova Crysta", variant: "ZX AT", category: "MPV", fuelType: "Diesel", transmission: "Automatic", seats: 7, color: "Pearl White", purchaseValue: 2450000 },
  { make: "Toyota", model: "Fortuner", variant: "Legender", category: "SUV", fuelType: "Diesel", transmission: "Automatic", seats: 7, color: "Attitude Black", purchaseValue: 4200000 },
  { make: "Hyundai", model: "Creta", variant: "SX(O)", category: "SUV", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Titan Grey", purchaseValue: 1850000 },
  { make: "Hyundai", model: "Venue", variant: "SX Plus", category: "SUV", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Denim Blue", purchaseValue: 1320000 },
  { make: "Maruti", model: "Swift Dzire", variant: "ZXI+", category: "Sedan", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Magma Grey", purchaseValue: 980000 },
  { make: "Maruti", model: "Ertiga", variant: "ZXI AT", category: "MPV", fuelType: "CNG", transmission: "Automatic", seats: 7, color: "Pearl Arctic White", purchaseValue: 1450000 },
  { make: "Honda", model: "City", variant: "ZX CVT", category: "Sedan", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Lunar Silver", purchaseValue: 1680000 },
  { make: "Honda", model: "Amaze", variant: "VX", category: "Sedan", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Meteoroid Grey", purchaseValue: 920000 },
  { make: "Mahindra", model: "XUV700", variant: "AX7 L", category: "SUV", fuelType: "Diesel", transmission: "Automatic", seats: 7, color: "Dazzling Silver", purchaseValue: 2650000 },
  { make: "Mahindra", model: "Scorpio-N", variant: "Z8 L", category: "SUV", fuelType: "Diesel", transmission: "Automatic", seats: 7, color: "Napoli Black", purchaseValue: 2250000 },
  { make: "Kia", model: "Seltos", variant: "HTX+", category: "SUV", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Gravity Grey", purchaseValue: 1780000 },
  { make: "Kia", model: "Carens", variant: "Luxury Plus", category: "MPV", fuelType: "Diesel", transmission: "Automatic", seats: 7, color: "Sparkling Silver", purchaseValue: 1950000 },
  { make: "Tata", model: "Nexon", variant: "Fearless+", category: "SUV", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Flame Red", purchaseValue: 1250000 },
  { make: "Tata", model: "Punch", variant: "Accomplished", category: "Hatchback", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Meteor Bronze", purchaseValue: 850000 },
  { make: "MG", model: "Hector", variant: "Sharp Pro", category: "SUV", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Starry Black", purchaseValue: 2100000 },
  { make: "Skoda", model: "Slavia", variant: "Style", category: "Sedan", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Carbon Steel", purchaseValue: 1550000 },
  { make: "Volkswagen", model: "Virtus", variant: "Topline", category: "Sedan", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Rising Blue", purchaseValue: 1620000 },
  { make: "Toyota", model: "Glanza", variant: "V AT", category: "Hatchback", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Cafe White", purchaseValue: 980000 },
  { make: "Hyundai", model: "i20", variant: "Asta(O)", category: "Hatchback", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Amazon Grey", purchaseValue: 1050000 },
  { make: "Toyota", model: "Camry", variant: "Hybrid", category: "Luxury", fuelType: "Hybrid", transmission: "Automatic", seats: 5, color: "Precious Metal", purchaseValue: 4800000 },
  { make: "Mercedes-Benz", model: "E-Class", variant: "E 200", category: "Luxury", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Obsidian Black", purchaseValue: 7800000 },
  { make: "BMW", model: "3 Series", variant: "330i", category: "Luxury", fuelType: "Petrol", transmission: "Automatic", seats: 5, color: "Portimao Blue", purchaseValue: 7200000 },
  { make: "Force", model: "Traveller", variant: "3350", category: "Van", fuelType: "Diesel", transmission: "Manual", seats: 12, color: "White", purchaseValue: 1950000 },
  { make: "Maruti", model: "Eeco", variant: "5 STR AC", category: "Van", fuelType: "CNG", transmission: "Manual", seats: 5, color: "Superior White", purchaseValue: 620000 },
  { make: "Tata", model: "Tiago", variant: "XZ+", category: "Hatchback", fuelType: "Petrol", transmission: "Manual", seats: 5, color: "Daytona Grey", purchaseValue: 720000 },
];

const CUSTOMERS = [
  "Meridian Logistics Pvt Ltd",
  "Deccan Soft Systems",
  "Hyderabad Corporate Services",
  "Aurora Hotels Group",
  "Sai Krishna Travels",
  "Orbit Pharma Ltd",
  "GreenField Constructions",
  "Nexus Advisory LLP",
  "Pearl City Events",
  "Gulf Bridge Trading LLC",
  "Ravi Corporate Mobility",
  "Summit Infra Projects",
];

const VENDORS = [
  "City Auto Care",
  "HDFC Ergo",
  "MRF Centre",
  "Indian Oil Fleet",
  "Bosch Car Service",
  "MyTVS Workshop",
  "Acko General Insurance",
];

function pad(n: number, w = 2) {
  return String(n).padStart(w, "0");
}

function statusForIndex(i: number): VehicleStatus {
  if (i < 10) return "OnRent";
  if (i < 12) return "Reserved";
  if (i < 15) return "Maintenance";
  if (i === 24) return "Inactive";
  return "Available";
}

function buildCompanyFleet(workspaceId: string): Vehicle[] {
  return FLEET_SPEC.map((spec, i) => {
    const n = i + 1;
    const year = 2021 + (i % 5);
    return {
      id: `veh-co-${pad(n)}`,
      workspaceId,
      code: `CR-CO-${pad(n, 3)}`,
      registrationNumber: `TS09 GN ${1000 + n}`,
      make: spec.make,
      model: spec.model,
      year,
      color: spec.color,
      vin: `MBJGN${pad(n, 4)}HYD${year}`,
      ownershipType: "CompanyOwned" as const,
      ownerId: null,
      market: "india" as const,
      currency: "INR" as const,
      status: statusForIndex(i),
      odometerKm: 8000 + i * 2750,
      insuranceExpiry: i % 7 === 0 ? "2026-04-15" : `2026-${pad(6 + (i % 6))}-28`,
      rcExpiry: `2030-${pad(1 + (i % 12))}-15`,
      notes: "Gnanova Fleet demo — company-owned",
      createdAt: now,
      variant: spec.variant,
      category: spec.category,
      fuelType: spec.fuelType,
      transmission: spec.transmission,
      seatingCapacity: spec.seats,
      purchaseDate: `${year - 1}-0${1 + (i % 9)}-12`,
      purchaseValue: spec.purchaseValue,
      nextServiceDue: i % 5 === 0 ? "2026-03-25" : `2026-0${4 + (i % 5)}-10`,
      permitExpiry: `2027-${pad(1 + (i % 12))}-20`,
      lastServiceDate: `2026-0${1 + (i % 2)}-${pad(5 + (i % 20))}`,
      dailyRate:
        spec.category === "Luxury"
          ? 4500
          : spec.category === "SUV" || spec.category === "MPV"
            ? 2200
            : spec.category === "Van"
              ? 1800
              : 1400,
    };
  });
}

function buildCustomers(workspaceId: string): Customer[] {
  const rows: Array<Omit<Customer, "workspaceId" | "createdAt">> = [
    { id: "cus-001", code: "CUS-001", type: "Corporate", name: "Meridian Logistics Pvt Ltd", legalName: "Meridian Logistics Private Limited", phone: "+91 40 4001 1001", email: "fleet@meridianlog.example", addressLine1: "Plot 12, HITEC City", addressLine2: "Madhapur", city: "Hyderabad", state: "Telangana", postalCode: "500081", country: "India", taxId: "36AABCM1001A1Z1", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-ML-1001", kycVerified: true, status: "Active", notes: "Corporate account", outstandingBalance: 48000, currency: "INR" },
    { id: "cus-002", code: "CUS-002", type: "Corporate", name: "Deccan Soft Systems", legalName: "Deccan Soft Systems Pvt Ltd", phone: "+91 40 4002 2002", email: "travel@deccansoft.example", addressLine1: "Cyber Towers B2", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500081", country: "India", taxId: "36AABCD2002A1Z2", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-DS-2002", kycVerified: true, status: "Active", notes: "", outstandingBalance: 24000, currency: "INR" },
    { id: "cus-003", code: "CUS-003", type: "Corporate", name: "Hyderabad Corporate Services", legalName: "Hyderabad Corporate Services LLP", phone: "+91 40 4003 3003", email: "ops@hcs.example", addressLine1: "Banjara Hills Rd 2", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500034", country: "India", taxId: "36AABCH3003A1Z3", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-HC-3003", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
    { id: "cus-004", code: "CUS-004", type: "Corporate", name: "Aurora Hotels Group", legalName: "Aurora Hotels India Pvt Ltd", phone: "+91 40 4004 4004", email: "concierge@aurorahotels.example", addressLine1: "Gachibowli Outer Ring", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500032", country: "India", taxId: "36AABCA4004A1Z4", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-AH-4004", kycVerified: true, status: "Active", notes: "", outstandingBalance: 114000, currency: "INR" },
    { id: "cus-005", code: "CUS-005", type: "Corporate", name: "Sai Krishna Travels", legalName: "Sai Krishna Travels", phone: "+91 98480 55005", email: "bookings@sktravels.example", addressLine1: "Kukatpally", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500072", country: "India", taxId: "36AABCS5005A1Z5", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-SK-5005", kycVerified: false, status: "Active", notes: "KYC pending refresh", outstandingBalance: 14000, currency: "INR" },
    { id: "cus-006", code: "CUS-006", type: "Corporate", name: "Orbit Pharma Ltd", legalName: "Orbit Pharma Limited", phone: "+91 40 4006 6006", email: "admin@orbitpharma.example", addressLine1: "Genome Valley", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500078", country: "India", taxId: "36AABCO6006A1Z6", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-OP-6006", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
    { id: "cus-007", code: "CUS-007", type: "Individual", name: "Ananya Reddy", legalName: "Ananya Reddy", phone: "+91 90000 7007", email: "ananya.reddy@example.com", addressLine1: "Jubilee Hills", addressLine2: "Road 36", city: "Hyderabad", state: "Telangana", postalCode: "500033", country: "India", taxId: "", licenceNumber: "TS09 20210001234", licenceExpiry: "2028-06-15", kycDocumentType: "Driving Licence", kycDocumentRef: "DL-AR-7007", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
    { id: "cus-008", code: "CUS-008", type: "Individual", name: "Rahul Mehta", legalName: "Rahul Mehta", phone: "+91 90000 8008", email: "rahul.mehta@example.com", addressLine1: "Kondapur", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500084", country: "India", taxId: "", licenceNumber: "TS09 20190005678", licenceExpiry: "2027-11-01", kycDocumentType: "Driving Licence", kycDocumentRef: "DL-RM-8008", kycVerified: true, status: "Active", notes: "", outstandingBalance: 7000, currency: "INR" },
    { id: "cus-009", code: "CUS-009", type: "Corporate", name: "Pearl City Events", legalName: "Pearl City Events Pvt Ltd", phone: "+91 40 4009 9009", email: "ops@pearlcity.example", addressLine1: "Secunderabad", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500003", country: "India", taxId: "36AABCP9009A1Z9", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-PC-9009", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
    { id: "cus-010", code: "CUS-010", type: "Corporate", name: "GreenField Constructions", legalName: "GreenField Constructions Pvt Ltd", phone: "+91 40 4010 1010", email: "mobility@greenfield.example", addressLine1: "Kompally", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500014", country: "India", taxId: "36AABCG1010A1ZA", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-GF-1010", kycVerified: true, status: "Active", notes: "", outstandingBalance: 28000, currency: "INR" },
    { id: "cus-011", code: "CUS-011", type: "Individual", name: "Priya Nair", legalName: "Priya Nair", phone: "+91 90000 1011", email: "priya.nair@example.com", addressLine1: "Gachibowli", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500032", country: "India", taxId: "", licenceNumber: "TS09 20200009999", licenceExpiry: "2029-03-20", kycDocumentType: "Aadhaar + DL", kycDocumentRef: "KYC-PN-1011", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
    { id: "cus-012", code: "CUS-012", type: "Corporate", name: "Summit Infra Projects", legalName: "Summit Infra Projects Ltd", phone: "+91 40 4012 1212", email: "fleet@summitinfra.example", addressLine1: "Financial District", addressLine2: "", city: "Hyderabad", state: "Telangana", postalCode: "500032", country: "India", taxId: "36AABCS1212A1ZB", licenceNumber: "", licenceExpiry: "", kycDocumentType: "GST Certificate", kycDocumentRef: "GST-SI-1212", kycVerified: true, status: "Active", notes: "", outstandingBalance: 0, currency: "INR" },
  ];
  return rows.map((r) => ({ ...r, workspaceId, createdAt: now }));
}

function buildMaintenance(workspaceId: string, vehicles: Vehicle[]): MaintenanceEvent[] {
  const rows: MaintenanceEvent[] = [];
  let id = 1;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    rows.push({
      id: `mnt-${pad(id++, 3)}`,
      workspaceId,
      vehicleId: v.id,
      serviceDate: v.lastServiceDate ?? "2026-01-15",
      odometerKm: Math.max(1000, v.odometerKm - 2500),
      description: i % 2 === 0 ? "Periodic service + oil change" : "Brake inspection and alignment",
      vendor: i % 2 === 0 ? "MyTVS Workshop" : "City Auto Care",
      cost: 4500 + (i % 6) * 800,
      currency: "INR",
      createdAt: now,
    });
    if (i % 4 === 0) {
      rows.push({
        id: `mnt-${pad(id++, 3)}`,
        workspaceId,
        vehicleId: v.id,
        serviceDate: "2025-11-10",
        odometerKm: Math.max(500, v.odometerKm - 8000),
        description: "Tyre replacement",
        vendor: "MRF Centre",
        cost: 22000,
        currency: "INR",
        createdAt: now,
      });
    }
  }
  return rows;
}

function buildBookings(
  workspaceId: string,
  vehicles: Vehicle[],
  customers: Customer[],
  activeRentals: DemoActiveRental[],
): Booking[] {
  const byName = new Map(customers.map((c) => [c.name, c]));
  const rows: Booking[] = [];
  // Align Phase C bookings with Phase B demo rentals
  activeRentals.forEach((r, i) => {
    const customer = byName.get(r.customerName) ?? customers[i % customers.length];
    const vehicle = vehicles.find((v) => v.id === r.vehicleId)!;
    const daily = vehicle.dailyRate ?? Math.round(r.monthlyRate / 30);
    const { days, total } = seedBookingPrice(daily, r.startDate, r.endDate);
    rows.push({
      id: `bk-${pad(i + 1, 3)}`,
      workspaceId,
      code: `BK-2026-${pad(i + 1, 3)}`,
      customerId: customer.id,
      vehicleId: r.vehicleId,
      startDate: r.startDate,
      endDate: r.endDate,
      startTime: "09:00",
      endTime: "18:00",
      dailyRate: daily,
      days,
      totalAmount: total,
      currency: "INR",
      status: r.status === "Active" ? "Active" : "Reserved",
      notes: "December 2026 demo booking",
      createdAt: now,
      updatedAt: now,
    });
  });
  // Historical completed hires (November 2026) — do not block December availability
  const available = vehicles.filter((v) => v.status === "Available");
  available.slice(0, 3).forEach((v, i) => {
    const customer = customers[(i + 6) % customers.length];
    const startDate = `2026-11-${pad(2 + i * 3)}`;
    const endDate = `2026-11-${pad(6 + i * 3)}`;
    const daily = v.dailyRate ?? 1400;
    const { days, total } = seedBookingPrice(daily, startDate, endDate);
    rows.push({
      id: `bk-${pad(activeRentals.length + i + 1, 3)}`,
      workspaceId,
      code: `BK-2026-${pad(activeRentals.length + i + 1, 3)}`,
      customerId: customer.id,
      vehicleId: v.id,
      startDate,
      endDate,
      startTime: "10:00",
      endTime: "17:00",
      dailyRate: daily,
      days,
      totalAmount: total,
      currency: "INR",
      status: "Completed",
      notes: "Historical completed hire (pre-demo)",
      createdAt: now,
      updatedAt: now,
    });
  });
  // One cancelled December booking for demo (Cancelled does not block availability)
  if (available[3]) {
    const v = available[3];
    const customer = customers[7];
    const startDate = "2026-12-10";
    const endDate = "2026-12-14";
    const daily = v.dailyRate ?? 1400;
    const { days, total } = seedBookingPrice(daily, startDate, endDate);
    rows.push({
      id: `bk-${pad(rows.length + 1, 3)}`,
      workspaceId,
      code: `BK-2026-${pad(rows.length + 1, 3)}`,
      customerId: customer.id,
      vehicleId: v.id,
      startDate,
      endDate,
      startTime: "09:00",
      endTime: "18:00",
      dailyRate: daily,
      days,
      totalAmount: total,
      currency: "INR",
      status: "Cancelled",
      notes: "Customer cancelled",
      createdAt: now,
      updatedAt: now,
    });
  }
  // Confirmed upcoming hire — Phase D agreement generation demo path
  if (available[4]) {
    const v = available[4];
    const customer = customers[10];
    const startDate = "2026-12-20";
    const endDate = "2026-12-27";
    const daily = v.dailyRate ?? 1600;
    const { days, total } = seedBookingPrice(daily, startDate, endDate);
    rows.push({
      id: `bk-${pad(rows.length + 1, 3)}`,
      workspaceId,
      code: `BK-2026-${pad(rows.length + 1, 3)}`,
      customerId: customer.id,
      vehicleId: v.id,
      startDate,
      endDate,
      startTime: "09:00",
      endTime: "18:00",
      dailyRate: daily,
      days,
      totalAmount: total,
      currency: "INR",
      status: "Confirmed",
      notes: "Confirmed hire — eligible for rental agreement",
      createdAt: now,
      updatedAt: now,
    });
  }
  return rows;
}

function buildRentalAgreements(
  workspaceId: string,
  bookings: Booking[],
  customers: Customer[],
  vehicles: Vehicle[],
): CustomerRentalAgreement[] {
  const byId = (id: string) => customers.find((c) => c.id === id)!;
  const veh = (id: string) => vehicles.find((v) => v.id === id)!;
  const rows: CustomerRentalAgreement[] = [];
  const active = bookings.find((b) => b.status === "Active");
  const reserved = bookings.find((b) => b.status === "Reserved");
  const confirmed = bookings.find((b) => b.status === "Confirmed");

  const push = (
    booking: Booking,
    status: CustomerRentalAgreement["status"],
    approvalStatus: CustomerRentalAgreement["approvalStatus"],
    idx: number,
    extras: Partial<CustomerRentalAgreement> = {},
  ) => {
    const customer = byId(booking.customerId);
    const vehicle = veh(booking.vehicleId);
    const createdAt = now;
    rows.push({
      id: `ra-${pad(idx, 3)}`,
      workspaceId,
      agreementNumber: `CRA-2026-${pad(idx, 3)}`,
      bookingId: booking.id,
      customerId: booking.customerId,
      vehicleId: booking.vehicleId,
      issueDate: "2026-12-01",
      startDate: booking.startDate,
      endDate: booking.endDate,
      rentalRate: booking.dailyRate,
      rentalDurationDays: booking.days,
      totalRentalAmount: booking.totalAmount,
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
      status,
      approvalStatus,
      approverName: extras.approverName ?? "",
      approvedAt: extras.approvedAt ?? null,
      rejectionReason: extras.rejectionReason ?? "",
      approvalComments: extras.approvalComments ?? "",
      activityHistory: extras.activityHistory ?? [
        {
          id: `act-seed-${idx}-1`,
          at: createdAt,
          action: "Created",
          actor: "Demo seed",
          note: "Seeded Phase D demonstration agreement",
          toStatus: status,
        },
      ],
      createdAt,
      updatedAt: createdAt,
      ...extras,
    });
  };

  if (active) {
    push(active, "Active", "Approved", 1, {
      approverName: "Ananya Fleet Ops",
      approvedAt: "2026-12-01T09:30:00.000Z",
      approvalComments: "Demo approval — active hire",
      activityHistory: [
        {
          id: "act-seed-1-1",
          at: "2026-11-28T10:00:00.000Z",
          action: "Created",
          actor: "Demo seed",
          note: "Draft created from active booking",
          toStatus: "Draft",
        },
        {
          id: "act-seed-1-2",
          at: "2026-11-29T11:00:00.000Z",
          action: "Submitted",
          actor: "Demo seed",
          note: "Submitted for demo approval",
          fromStatus: "Draft",
          toStatus: "PendingApproval",
        },
        {
          id: "act-seed-1-3",
          at: "2026-12-01T09:30:00.000Z",
          action: "Approved",
          actor: "Ananya Fleet Ops",
          note: "Demo approval — active hire",
          fromStatus: "PendingApproval",
          toStatus: "Active",
        },
      ],
    });
  }
  if (reserved) {
    push(reserved, "PendingApproval", "Pending", 2, {
      activityHistory: [
        {
          id: "act-seed-2-1",
          at: "2026-12-02T08:00:00.000Z",
          action: "Created",
          actor: "Demo seed",
          note: "Draft from reserved booking",
          toStatus: "Draft",
        },
        {
          id: "act-seed-2-2",
          at: "2026-12-03T10:00:00.000Z",
          action: "Submitted",
          actor: "Demo seed",
          note: "Awaiting demo approval",
          fromStatus: "Draft",
          toStatus: "PendingApproval",
        },
      ],
    });
  }
  // Leave Confirmed booking without an agreement so "Generate agreement" demo path stays open.
  void confirmed;
  return rows;
}

function buildIncome(workspaceId: string, vehicles: Vehicle[]): VehicleIncomeEntry[] {
  const rows: VehicleIncomeEntry[] = [];
  // Six months ending DEMO_PERIOD for executive trend charts
  const periods = ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03"];
  const factors: Record<string, number> = {
    "2025-10": 0.72,
    "2025-11": 0.78,
    "2025-12": 0.82,
    "2026-01": 0.85,
    "2026-02": 0.95,
    "2026-03": 1,
  };
  let id = 1;
  for (const period of periods) {
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.status === "Inactive") continue;
      const base =
        v.category === "Luxury"
          ? 95000
          : v.category === "SUV" || v.category === "MPV"
            ? 48000
            : v.category === "Van"
              ? 36000
              : 28000;
      let amount = Math.round(base * (factors[period] ?? 1));
      if (period === PERIOD) {
        if (v.status === "OnRent" || v.status === "Reserved") {
          // full period rate
        } else if (v.status === "Available" && i % 2 === 0) {
          amount = Math.round(base * 0.55); // completed short-hire in period
        } else {
          continue;
        }
      } else {
        if (i % 3 === 2 || i % 4 === 3) continue;
      }
      rows.push({
        id: `inc-${pad(id++, 3)}`,
        workspaceId,
        vehicleId: v.id,
        period,
        amount,
        currency: "INR",
        customerName: CUSTOMERS[i % CUSTOMERS.length],
        description: period === PERIOD ? "Monthly corporate rental" : "Historical rental revenue",
        createdAt: now,
      });
    }
  }
  return rows;
}

function buildExpenses(workspaceId: string, vehicles: Vehicle[]): VehicleExpense[] {
  const cats: ExpenseCategory[] = ["Fuel", "Maintenance", "Insurance", "Cleaning", "Tyres", "Permits", "Other"];
  const rows: VehicleExpense[] = [];
  let id = 1;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const count = 1 + (i % 3);
    for (let j = 0; j < count; j++) {
      const category = cats[(i + j) % cats.length];
      const day = pad(2 + ((i + j * 3) % 26));
      const amount =
        category === "Insurance"
          ? 3500 + (i % 5) * 400
          : category === "Fuel"
            ? 4200 + (i % 7) * 350
            : category === "Tyres"
              ? 12000
              : 2800 + (i % 9) * 500;
      rows.push({
        id: `exp-${pad(id++, 3)}`,
        workspaceId,
        vehicleId: v.id,
        category,
        amount,
        currency: "INR",
        incurredOn: `${PERIOD}-${day}`,
        vendor: VENDORS[(i + j) % VENDORS.length],
        description: `${category} — ${v.registrationNumber}`,
        createdAt: now,
      });
    }
  }
  // Prior month sample for trend/expenses continuity
  rows.push({
    id: `exp-${pad(id++, 3)}`,
    workspaceId,
    vehicleId: vehicles[0].id,
    category: "Maintenance",
    amount: 8900,
    currency: "INR",
    incurredOn: "2026-02-18",
    vendor: "City Auto Care",
    description: "February service",
    createdAt: now,
  });
  return rows;
}

function buildActiveRentals(workspaceId: string, vehicles: Vehicle[]): DemoActiveRental[] {
  // December 2026 demo window — each active/reserved rental covers DEMO_AS_OF_DATE.
  return vehicles
    .filter((v) => v.status === "OnRent" || v.status === "Reserved")
    .map((v, i) => ({
      id: `rent-${pad(i + 1, 3)}`,
      workspaceId,
      vehicleId: v.id,
      customerName: CUSTOMERS[i % CUSTOMERS.length],
      startDate: `2026-12-${pad(1 + (i % 4))}`,
      endDate: i % 3 === 0 ? `2027-01-${pad(5 + (i % 10))}` : `2026-12-${pad(18 + (i % 10))}`,
      monthlyRate: v.category === "Luxury" ? 95000 : v.category === "SUV" || v.category === "MPV" ? 48000 : 28000,
      currency: "INR" as CurrencyCode,
      status: v.status === "Reserved" ? ("PendingAgreement" as const) : ("Active" as const),
    }));
}

function buildReceivables(workspaceId: string, rentals: DemoActiveRental[]): DemoReceivable[] {
  return rentals.slice(0, 8).map((r, i) => ({
    id: `recv-${pad(i + 1, 3)}`,
    workspaceId,
    vehicleId: r.vehicleId,
    customerName: r.customerName,
    invoiceRef: `INV-CR-2026-${pad(100 + i, 3)}`,
    amount: Math.round(r.monthlyRate * (i % 3 === 0 ? 1 : 0.5)),
    currency: "INR" as CurrencyCode,
    dueDate: i % 2 === 0 ? "2026-12-02" : "2026-12-15",
    status: i % 2 === 0 ? ("Overdue" as const) : ("Open" as const),
  }));
}

function buildDeposits(workspaceId: string, rentals: DemoActiveRental[]): DemoDepositHeld[] {
  return rentals
    .filter((r) => r.status === "Active")
    .slice(0, 10)
    .map((r, i) => ({
      id: `dep-${pad(i + 1, 3)}`,
      workspaceId,
      vehicleId: r.vehicleId,
      customerName: r.customerName,
      amount: Math.round(r.monthlyRate * 0.5),
      currency: "INR" as CurrencyCode,
      heldSince: r.startDate,
    }));
}

/** Phase B seed: company-owned fleet demo + preserved M1 owner appendix. */
export function createSeedSnapshot(workspaceId = WS): CarRentalStoreSnapshot {
  const companyVehicles = buildCompanyFleet(workspaceId);
  const income = buildIncome(workspaceId, companyVehicles);
  const expenses = buildExpenses(workspaceId, companyVehicles);
  const activeRentals = buildActiveRentals(workspaceId, companyVehicles);
  const receivables = buildReceivables(workspaceId, activeRentals);
  const depositsHeld = buildDeposits(workspaceId, activeRentals);
  const customers = buildCustomers(workspaceId);
  const maintenanceEvents = buildMaintenance(workspaceId, companyVehicles);
  const bookings = buildBookings(workspaceId, companyVehicles, customers, activeRentals);
  const rentalAgreements = buildRentalAgreements(workspaceId, bookings, customers, companyVehicles);
  const invoiceExtractions = buildSeedInvoiceExtractions(workspaceId, companyVehicles);
  const phaseF = buildPhaseFSeed({
    workspaceId,
    customers,
    vehicles: companyVehicles,
    bookings,
  });

  // --- Preserved M1 third-party appendix (not primary demo) ---
  const legacyVehicles: Vehicle[] = [
    {
      id: "veh-001",
      workspaceId,
      code: "CR-V-001",
      registrationNumber: "TS09 AB 2145",
      make: "Toyota",
      model: "Innova Crysta",
      year: 2023,
      color: "White",
      vin: "MBJ12345HYD0001",
      ownershipType: "ThirdParty",
      ownerId: "own-001",
      market: "india",
      currency: "INR",
      status: "OnRent",
      odometerKm: 28450,
      insuranceExpiry: "2026-11-30",
      rcExpiry: "2031-03-15",
      notes: "M1 legacy third-party — preserved",
      createdAt: now,
    },
    {
      id: "veh-003",
      workspaceId,
      code: "CR-V-003",
      registrationNumber: "DXB R 55421",
      make: "Nissan",
      model: "Patrol",
      year: 2022,
      color: "Black",
      vin: "JN8AY2DXB0003",
      ownershipType: "ThirdParty",
      ownerId: "own-002",
      market: "uae",
      currency: "AED",
      status: "OnRent",
      odometerKm: 41000,
      insuranceExpiry: "2026-08-01",
      rcExpiry: "2027-08-01",
      notes: "M1 legacy UAE third-party — preserved",
      createdAt: now,
    },
  ];

  return {
    version: 7,
    workspaceId,
    owners: [
      {
        id: "own-001",
        workspaceId,
        code: "OWN-HYD-001",
        name: "Ravi Fleet Holdings",
        legalName: "Ravi Fleet Holdings Pvt Ltd",
        taxId: "36AABCR1234A1Z5",
        phone: "+91 98765 41001",
        email: "ravi.fleet@example.com",
        bankAccountName: "Ravi Fleet Holdings",
        bankAccountNumberMasked: "****4521",
        bankIfscOrIban: "HDFC0001234",
        market: "india",
        status: "Active",
        notes: "M1 legacy — preserved; not primary demo model",
        createdAt: now,
      },
      {
        id: "own-002",
        workspaceId,
        code: "OWN-DXB-001",
        name: "Al Noor Auto LLC",
        legalName: "Al Noor Auto LLC",
        taxId: "100123456700003",
        phone: "+971 50 123 4567",
        email: "accounts@alnoor.example",
        bankAccountName: "Al Noor Auto LLC",
        bankAccountNumberMasked: "****8890",
        bankIfscOrIban: "AE070331234567890123456",
        market: "uae",
        status: "Active",
        notes: "M1 legacy — preserved",
        createdAt: now,
      },
    ],
    vehicles: [...companyVehicles, ...legacyVehicles],
    agreements: [
      {
        id: "agr-001",
        workspaceId,
        code: "ORA-2026-001",
        ownerId: "own-001",
        vehicleId: "veh-001",
        market: "india",
        currency: "INR",
        monthlyRentFixed: 28000,
        startDate: "2026-01-01",
        endDate: null,
        paymentDayOfMonth: 5,
        status: "Active",
        notes: "M1 legacy owner rent — preserved",
        createdAt: now,
      },
      {
        id: "agr-003",
        workspaceId,
        code: "ORA-2026-003",
        ownerId: "own-002",
        vehicleId: "veh-003",
        market: "uae",
        currency: "AED",
        monthlyRentFixed: 4200,
        startDate: "2025-12-01",
        endDate: null,
        paymentDayOfMonth: 1,
        status: "Active",
        notes: "M1 legacy — preserved",
        createdAt: now,
      },
    ],
    expenses,
    income,
    settlements: [
      {
        id: "set-001",
        workspaceId,
        agreementId: "agr-001",
        ownerId: "own-001",
        vehicleId: "veh-001",
        period: "2026-02",
        currency: "INR",
        fixedRentAmount: 28000,
        deductions: 0,
        netPayable: 28000,
        status: "Paid",
        paidOn: "2026-02-05",
        notes: "M1 legacy settlement — preserved",
        createdAt: now,
      },
    ],
    activeRentals,
    receivables,
    depositsHeld,
    customers,
    bookings,
    maintenanceEvents,
    rentalAgreements,
    invoiceExtractions,
    rentalInvoices: phaseF.rentalInvoices,
    customerPayments: phaseF.customerPayments,
    paymentAllocations: phaseF.paymentAllocations,
    customerNotifications: phaseF.customerNotifications,
    notificationTemplates: phaseF.notificationTemplates,
    customerInvoiceExtractions: phaseF.customerInvoiceExtractions,
    collectionInvestigations: phaseF.collectionInvestigations,
  };
}
