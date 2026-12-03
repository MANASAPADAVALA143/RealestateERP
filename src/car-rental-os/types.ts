/** Car Rental OS — Fixed Owner Rent milestone types (isolated from property Rental OS). */

export type Market = "india" | "uae";
export type CurrencyCode = "INR" | "AED";

export type OwnerStatus = "Draft" | "Active" | "Suspended" | "Closed";
export type VehicleStatus = "Available" | "OnRent" | "Maintenance" | "Inactive";
export type OwnershipType = "CompanyOwned" | "ThirdParty";
export type AgreementStatus = "Draft" | "Active" | "Expired" | "Terminated";
export type SettlementStatus = "Draft" | "Payable" | "Paid" | "Cancelled";
export type ExpenseCategory =
  | "Maintenance"
  | "Fuel"
  | "Insurance"
  | "Registration"
  | "Tyres"
  | "Other";

export interface VehicleOwner {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  legalName: string;
  taxId: string;
  phone: string;
  email: string;
  bankAccountName: string;
  bankAccountNumberMasked: string;
  bankIfscOrIban: string;
  market: Market;
  status: OwnerStatus;
  notes: string;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  workspaceId: string;
  code: string;
  registrationNumber: string;
  make: string;
  model: string;
  year: number;
  color: string;
  vin: string;
  ownershipType: OwnershipType;
  ownerId: string | null;
  market: Market;
  currency: CurrencyCode;
  status: VehicleStatus;
  odometerKm: number;
  insuranceExpiry: string;
  rcExpiry: string;
  notes: string;
  createdAt: string;
}

/** Fixed monthly rent agreement between operator and third-party owner. No revenue share. */
export interface OwnerRentAgreement {
  id: string;
  workspaceId: string;
  code: string;
  ownerId: string;
  vehicleId: string;
  market: Market;
  currency: CurrencyCode;
  monthlyRentFixed: number;
  startDate: string;
  endDate: string | null;
  paymentDayOfMonth: number;
  status: AgreementStatus;
  notes: string;
  createdAt: string;
}

export interface VehicleExpense {
  id: string;
  workspaceId: string;
  vehicleId: string;
  category: ExpenseCategory;
  amount: number;
  currency: CurrencyCode;
  incurredOn: string;
  vendor: string;
  description: string;
  createdAt: string;
}

/** Customer rental income attributed to a vehicle for a period (collections stub for M1). */
export interface VehicleIncomeEntry {
  id: string;
  workspaceId: string;
  vehicleId: string;
  period: string; // YYYY-MM
  amount: number;
  currency: CurrencyCode;
  customerName: string;
  description: string;
  createdAt: string;
}

export interface OwnerSettlement {
  id: string;
  workspaceId: string;
  agreementId: string;
  ownerId: string;
  vehicleId: string;
  period: string; // YYYY-MM
  currency: CurrencyCode;
  fixedRentAmount: number;
  deductions: number;
  netPayable: number;
  status: SettlementStatus;
  paidOn: string | null;
  notes: string;
  createdAt: string;
}

export interface CarRentalStoreSnapshot {
  version: 1;
  workspaceId: string;
  owners: VehicleOwner[];
  vehicles: Vehicle[];
  agreements: OwnerRentAgreement[];
  expenses: VehicleExpense[];
  income: VehicleIncomeEntry[];
  settlements: OwnerSettlement[];
}

export interface VehicleProfitabilityRow {
  vehicleId: string;
  vehicleCode: string;
  registrationNumber: string;
  ownerName: string;
  period: string;
  income: number;
  ownerRent: number;
  expenses: number;
  profit: number;
  currency: CurrencyCode;
}
