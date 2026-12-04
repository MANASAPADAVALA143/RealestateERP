/** Car Rental OS — types (M1 owner-rent preserved; Phase B–D demo modules). */

export type Market = "india" | "uae";
export type CurrencyCode = "INR" | "AED";

export type OwnerStatus = "Draft" | "Active" | "Suspended" | "Closed";
export type VehicleStatus = "Available" | "OnRent" | "Maintenance" | "Inactive" | "Reserved";
export type OwnershipType = "CompanyOwned" | "ThirdParty";
export type AgreementStatus = "Draft" | "Active" | "Expired" | "Terminated";
export type SettlementStatus = "Draft" | "Payable" | "Paid" | "Cancelled";
export type ExpenseCategory =
  | "Maintenance"
  | "Fuel"
  | "Insurance"
  | "Registration"
  | "Tyres"
  | "Cleaning"
  | "Permits"
  | "Other";

export type VehicleCategory = "Sedan" | "SUV" | "MPV" | "Hatchback" | "Luxury" | "Van";
export type FuelType = "Petrol" | "Diesel" | "Hybrid" | "Electric" | "CNG";
export type TransmissionType = "Manual" | "Automatic";

export type CustomerType = "Individual" | "Corporate";
export type CustomerStatus = "Active" | "Inactive" | "Blocked";
export type BookingStatus = "Draft" | "Confirmed" | "Reserved" | "Active" | "Completed" | "Cancelled";

/** Customer rental contract lifecycle (Phase D) — distinct from M1 OwnerRentAgreement. */
export type CustomerRentalAgreementStatus =
  | "Draft"
  | "PendingApproval"
  | "Approved"
  | "Active"
  | "Completed"
  | "Cancelled"
  | "Expired"
  | "Rejected";

export type CustomerRentalApprovalStatus =
  | "NotSubmitted"
  | "Pending"
  | "Approved"
  | "Rejected";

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

export interface MaintenanceEvent {
  id: string;
  workspaceId: string;
  vehicleId: string;
  serviceDate: string;
  odometerKm: number;
  description: string;
  vendor: string;
  cost: number;
  currency: CurrencyCode;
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
  /** Phase B/C enrichments (optional for legacy M1 rows) */
  variant?: string;
  category?: VehicleCategory;
  fuelType?: FuelType;
  transmission?: TransmissionType;
  seatingCapacity?: number;
  purchaseDate?: string;
  purchaseValue?: number;
  nextServiceDue?: string;
  /** Phase C */
  permitExpiry?: string;
  lastServiceDate?: string;
  dailyRate?: number;
}

export interface Customer {
  id: string;
  workspaceId: string;
  code: string;
  type: CustomerType;
  name: string;
  legalName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  taxId: string;
  /** Licence / KYC metadata only — no file upload or OCR */
  licenceNumber: string;
  licenceExpiry: string;
  kycDocumentType: string;
  kycDocumentRef: string;
  kycVerified: boolean;
  status: CustomerStatus;
  notes: string;
  outstandingBalance: number;
  currency: CurrencyCode;
  createdAt: string;
}

export interface Booking {
  id: string;
  workspaceId: string;
  code: string;
  customerId: string;
  vehicleId: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  dailyRate: number;
  days: number;
  totalAmount: number;
  currency: CurrencyCode;
  status: BookingStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRentalAgreementActivity {
  id: string;
  at: string;
  action: string;
  actor: string;
  note: string;
  fromStatus?: CustomerRentalAgreementStatus;
  toStatus?: CustomerRentalAgreementStatus;
}

/** Customer ↔ company rental contract linked to a booking (Phase D). */
export interface CustomerRentalAgreement {
  id: string;
  workspaceId: string;
  agreementNumber: string;
  bookingId: string;
  customerId: string;
  vehicleId: string;
  issueDate: string;
  startDate: string;
  endDate: string;
  rentalRate: number;
  rentalDurationDays: number;
  totalRentalAmount: number;
  currency: CurrencyCode;
  mileageAllowance: string;
  fuelPolicy: string;
  depositTerms: string;
  lateReturnTerms: string;
  damageTerms: string;
  insuranceTerms: string;
  cancellationTerms: string;
  additionalTerms: string;
  companyLegalName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  customerSnapshotName: string;
  customerSnapshotPhone: string;
  customerSnapshotEmail: string;
  customerSnapshotAddress: string;
  vehicleSnapshotLabel: string;
  vehicleSnapshotRegistration: string;
  status: CustomerRentalAgreementStatus;
  approvalStatus: CustomerRentalApprovalStatus;
  approverName: string;
  approvedAt: string | null;
  rejectionReason: string;
  approvalComments: string;
  activityHistory: CustomerRentalAgreementActivity[];
  createdAt: string;
  updatedAt: string;
}

/** Fixed monthly rent agreement between operator and third-party owner (M1 — preserved). */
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
  /** Phase E — optional invoice intelligence linkage */
  invoiceNumber?: string;
  taxableAmount?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  sourceExtractionId?: string;
}

export type InvoiceExtractionStatus =
  | "Uploaded"
  | "ExtractionPending"
  | "Extracted"
  | "NeedsReview"
  | "Reviewed"
  | "Saved"
  | "Rejected";

export type ExtractedFieldReviewStatus = "Unreviewed" | "Accepted" | "Corrected" | "Missing";

export interface ExtractedField<T = string> {
  value: T;
  confidence: number; // 0–1 simulated
  reviewStatus: ExtractedFieldReviewStatus;
  uncertain?: boolean;
}

export interface InvoiceExtractionActivity {
  id: string;
  at: string;
  action: string;
  actor: string;
  note: string;
  fromStatus?: InvoiceExtractionStatus;
  toStatus?: InvoiceExtractionStatus;
}

/** Phase E — local demo invoice intelligence job (simulated extraction). */
export interface InvoiceExtractionRecord {
  id: string;
  workspaceId: string;
  code: string;
  status: InvoiceExtractionStatus;
  sampleId: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  /** IndexedDB object key when a real upload blob is stored; samples use null. */
  blobKey: string | null;
  supplierName: ExtractedField<string>;
  supplierGstin: ExtractedField<string>;
  supplierAddress: ExtractedField<string>;
  invoiceNumber: ExtractedField<string>;
  invoiceDate: ExtractedField<string>;
  dueDate: ExtractedField<string>;
  vehicleRegistration: ExtractedField<string>;
  vehicleId: ExtractedField<string>;
  vehicleLabel: ExtractedField<string>;
  category: ExtractedField<ExpenseCategory | "">;
  description: ExtractedField<string>;
  taxableAmount: ExtractedField<number>;
  cgst: ExtractedField<number>;
  sgst: ExtractedField<number>;
  igst: ExtractedField<number>;
  totalGst: ExtractedField<number>;
  invoiceTotal: ExtractedField<number>;
  paymentStatus: ExtractedField<string>;
  currency: CurrencyCode;
  savedExpenseId: string | null;
  activityHistory: InvoiceExtractionActivity[];
  createdAt: string;
  updatedAt: string;
  extractedAt: string | null;
  reviewedAt: string | null;
  savedAt: string | null;
}

/** Customer rental income attributed to a vehicle for a period. */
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
  period: string;
  currency: CurrencyCode;
  fixedRentAmount: number;
  deductions: number;
  netPayable: number;
  status: SettlementStatus;
  paidOn: string | null;
  notes: string;
  createdAt: string;
}

/** Phase B dashboard support — preserved; not full booking module. */
export interface DemoActiveRental {
  id: string;
  workspaceId: string;
  vehicleId: string;
  customerName: string;
  startDate: string;
  endDate: string;
  monthlyRate: number;
  currency: CurrencyCode;
  status: "Active" | "PendingAgreement";
}

export interface DemoReceivable {
  id: string;
  workspaceId: string;
  vehicleId: string;
  customerName: string;
  invoiceRef: string;
  amount: number;
  currency: CurrencyCode;
  dueDate: string;
  status: "Open" | "Overdue";
}

export interface DemoDepositHeld {
  id: string;
  workspaceId: string;
  vehicleId: string;
  customerName: string;
  amount: number;
  currency: CurrencyCode;
  heldSince: string;
}

/** Phase F — customer rental billing lifecycle. */
export type RentalInvoiceStatus =
  | "Draft"
  | "PendingReview"
  | "Approved"
  | "Issued"
  | "PartiallyPaid"
  | "Paid"
  | "Overdue"
  | "Cancelled";

export type RentalInvoiceLineType =
  | "Rental"
  | "Extension"
  | "ExtraKm"
  | "LateReturn"
  | "Fuel"
  | "Damage"
  | "TollParking"
  | "Discount"
  | "Other";

export interface RentalInvoiceLineItem {
  id: string;
  type: RentalInvoiceLineType;
  description: string;
  quantity: number;
  unitRate: number;
  amount: number;
}

export interface RentalInvoice {
  id: string;
  workspaceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  billingPeriod: string; // YYYY-MM — Phase F uses 2026-12
  customerId: string;
  customerName: string;
  customerGstin: string;
  billingAddress: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleLabel: string;
  bookingId: string | null;
  bookingCode: string;
  agreementId: string | null;
  rentalStart: string;
  rentalEnd: string;
  lineItems: RentalInvoiceLineItem[];
  rentalCharges: number;
  additionalCharges: number;
  discountAmount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalAmount: number;
  creditAdjustments: number;
  currency: CurrencyCode;
  paymentTerms: string;
  status: RentalInvoiceStatus;
  source: "Manual" | "FromBooking" | "CustomerExtraction";
  sourceExtractionId: string | null;
  documentBlobKey: string | null;
  notes: string;
  reviewedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod = "Cash" | "BankTransfer" | "UPI" | "Card" | "Other";
export type CustomerPaymentStatus = "Posted" | "Reversed";

export interface CustomerPayment {
  id: string;
  workspaceId: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  paymentDate: string;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  reference: string;
  remarks: string;
  status: CustomerPaymentStatus;
  createdAt: string;
}

export interface PaymentAllocation {
  id: string;
  workspaceId: string;
  paymentId: string;
  invoiceId: string;
  amount: number;
  createdAt: string;
}

export type NotificationChannel = "WhatsApp" | "Email" | "InApp";
export type NotificationDeliveryStatus =
  | "Pending"
  | "Queued"
  | "SentSimulated"
  | "FailedSimulated"
  | "Cancelled";

export type NotificationEventType =
  | "InvoiceIssued"
  | "DueIn3Days"
  | "DueToday"
  | "Overdue"
  | "Overdue7"
  | "Overdue15"
  | "Overdue30"
  | "PaymentReceived"
  | "PartialPayment"
  | "FullySettled"
  | "BookingConfirmation"
  | "AgreementExpiry";

export interface CustomerNotification {
  id: string;
  workspaceId: string;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  customerId: string;
  customerName: string;
  recipient: string;
  invoiceId: string | null;
  invoiceNumber: string;
  bookingId: string | null;
  subject: string;
  body: string;
  status: NotificationDeliveryStatus;
  retryCount: number;
  errorDetails: string;
  dedupeKey: string;
  createdAt: string;
  sentAt: string | null;
}

export interface NotificationTemplate {
  id: string;
  eventType: NotificationEventType;
  channel: NotificationChannel;
  name: string;
  subject: string;
  body: string;
  enabled: boolean;
}

export type CollectionInvestigationStatus = "Open" | "Recommended" | "Approved" | "Dismissed";

export interface CollectionAgentInvestigation {
  id: string;
  workspaceId: string;
  customerId: string;
  customerName: string;
  invoiceId: string;
  invoiceNumber: string;
  outstanding: number;
  dueDate: string;
  daysOverdue: number;
  priority: "Low" | "Medium" | "High" | "Critical";
  reason: string;
  evidence: string[];
  recommendedAction: string;
  draftWhatsApp: string;
  draftEmail: string;
  confidenceNote: string;
  status: CollectionInvestigationStatus;
  createdAt: string;
  updatedAt: string;
}

/** Phase F — customer rental invoice extraction (separate from vendor Phase E). */
export type CustomerInvoiceExtractionStatus =
  | "Uploaded"
  | "ExtractionPending"
  | "Extracted"
  | "NeedsReview"
  | "Reviewed"
  | "Approved"
  | "Rejected";

export interface CustomerInvoiceExtraction {
  id: string;
  workspaceId: string;
  code: string;
  status: CustomerInvoiceExtractionStatus;
  sampleId: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  blobKey: string | null;
  invoiceNumber: ExtractedField<string>;
  invoiceDate: ExtractedField<string>;
  dueDate: ExtractedField<string>;
  customerName: ExtractedField<string>;
  customerPhone: ExtractedField<string>;
  customerEmail: ExtractedField<string>;
  customerGstin: ExtractedField<string>;
  billingAddress: ExtractedField<string>;
  vehicleRegistration: ExtractedField<string>;
  bookingCode: ExtractedField<string>;
  rentalStart: ExtractedField<string>;
  rentalEnd: ExtractedField<string>;
  rentalCharges: ExtractedField<number>;
  additionalCharges: ExtractedField<number>;
  discountAmount: ExtractedField<number>;
  taxableAmount: ExtractedField<number>;
  cgst: ExtractedField<number>;
  sgst: ExtractedField<number>;
  igst: ExtractedField<number>;
  invoiceTotal: ExtractedField<number>;
  matchedCustomerId: string | null;
  matchedVehicleId: string | null;
  matchedBookingId: string | null;
  matchedAgreementId: string | null;
  savedInvoiceId: string | null;
  currency: CurrencyCode;
  activityHistory: InvoiceExtractionActivity[];
  createdAt: string;
  updatedAt: string;
  extractedAt: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
}

export interface CarRentalStoreSnapshot {
  /**
   * v2 = Phase B company-owned demo
   * v3 = Phase C customers + bookings + maintenance
   * v4 = December 2026 booking demo dates + status as-of alignment
   * v5 = Phase D customer rental agreements
   * v6 = Phase E invoice intelligence (simulated extraction)
   * v7 = Phase F rental billing, AR, collections, notifications
   */
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  workspaceId: string;
  owners: VehicleOwner[];
  vehicles: Vehicle[];
  agreements: OwnerRentAgreement[];
  expenses: VehicleExpense[];
  income: VehicleIncomeEntry[];
  settlements: OwnerSettlement[];
  activeRentals?: DemoActiveRental[];
  /** March/legacy Phase B seed receivables — read-only display; not Phase F ledger. */
  receivables?: DemoReceivable[];
  depositsHeld?: DemoDepositHeld[];
  /** Phase C */
  customers?: Customer[];
  bookings?: Booking[];
  maintenanceEvents?: MaintenanceEvent[];
  /** Phase D */
  rentalAgreements?: CustomerRentalAgreement[];
  /** Phase E — vendor expense extractions */
  invoiceExtractions?: InvoiceExtractionRecord[];
  /** Phase F */
  rentalInvoices?: RentalInvoice[];
  customerPayments?: CustomerPayment[];
  paymentAllocations?: PaymentAllocation[];
  customerNotifications?: CustomerNotification[];
  notificationTemplates?: NotificationTemplate[];
  customerInvoiceExtractions?: CustomerInvoiceExtraction[];
  collectionInvestigations?: CollectionAgentInvestigation[];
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

export interface DashboardKpis {
  period: string;
  totalVehicles: number;
  available: number;
  rented: number;
  maintenance: number;
  reserved: number;
  inactive: number;
  activeRentals: number;
  pendingAgreements: number;
  monthlyRevenue: number;
  receivablesOpen: number;
  receivablesOverdue: number;
  depositsHeld: number;
  operatingExpenses: number;
  estimatedContribution: number;
  currency: CurrencyCode;
}
