import {
  deriveInvoicePaymentFields,
  invoiceOutstanding,
  PHASE_F_AS_OF_DATE,
  PHASE_F_BILLING_PERIOD,
  validateGstArithmetic,
} from "./billing.ts";
import {
  computeBookingPrice,
  DEMO_AS_OF_DATE,
  deriveVehicleStatusFromBookings,
  validateBookingUpsert,
} from "./booking.ts";
import { createSeedSnapshot } from "./data.ts";
import { buildSettlementDraft, currentPeriod } from "./calc.ts";
import {
  buildCustomerExtractionActivity,
  customerExtractionNeedsReview,
  emptyCustomerExtractionFields,
  getCustomerSample,
  matchCustomerEntities,
  resolveCustomerSampleFromFileName,
  simulateCustomerExtraction,
  validateCustomerExtractionBeforeApprove,
  type CustomerSampleId,
} from "./customer-invoice-extraction.ts";
import {
  buildExtractionActivity,
  deriveNeedsReview,
  emptyExtractionFields,
  expenseAlreadyLinked,
  getSample,
  nextStatusAfterExtract,
  resolveSampleIdFromFileName,
  round2,
  SAMPLE_INVOICES,
  SIMULATED_EXTRACTION_LABEL,
  simulateExtraction,
  validateBeforeSave,
  validateUploadFile,
  type SampleInvoiceId,
} from "./invoice-extraction.ts";
import {
  invoiceNotificationVars,
  notificationDedupeKey,
  renderTemplate,
  simulateDelivery,
} from "./notifications.ts";
import {
  buildActivity,
  canApproveOrReject,
  canEditAgreement,
  canSubmitForApproval,
  nextStatusAfterApproval,
  populateAgreementFromBooking,
  validateAgreementUpsert,
  validateCreateFromBooking,
  type AgreementDraftInput,
} from "./rental-agreement.ts";
import {
  applyConfirmedUpgrade,
  loadSnapshotFromStorage,
  persistSnapshot,
  type CarRentalStorage,
  type PendingSnapshotUpgrade,
} from "./snapshot-migration.ts";
import type {
  Booking,
  BookingStatus,
  CarRentalStoreSnapshot,
  CollectionAgentInvestigation,
  Customer,
  CustomerInvoiceExtraction,
  CustomerNotification,
  CustomerPayment,
  CustomerRentalAgreement,
  ExpenseCategory,
  ExtractedField,
  InvoiceExtractionRecord,
  MaintenanceEvent,
  NotificationChannel,
  NotificationEventType,
  OwnerRentAgreement,
  OwnerSettlement,
  PaymentAllocation,
  PaymentMethod,
  RentalInvoice,
  RentalInvoiceLineItem,
  RentalInvoiceStatus,
  Vehicle,
  VehicleExpense,
  VehicleIncomeEntry,
  VehicleOwner,
} from "./types.ts";

export {
  STORAGE_PREFIX,
  SNAPSHOT_VERSION,
  bootstrapSnapshot,
  type CarRentalStorage,
  type PendingSnapshotUpgrade,
  type SnapshotBootstrap,
} from "./snapshot-migration.ts";

type Listener = () => void;

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultStorage(): CarRentalStorage | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage;
}

export type BookingUpsertInput = Omit<
  Booking,
  "id" | "workspaceId" | "createdAt" | "updatedAt" | "days" | "totalAmount" | "code"
> & { id?: string; code?: string };

/** In-browser store for Car Rental OS — local demo only; no production DB / AR ledger writes. */
export class CarRentalStore {
  private workspaceId: string;
  private snap: CarRentalStoreSnapshot;
  private storage: CarRentalStorage | null;
  private pendingUpgrade: PendingSnapshotUpgrade | null;
  private listeners = new Set<Listener>();

  constructor(workspaceId: string, storage: CarRentalStorage | null = defaultStorage()) {
    this.workspaceId = workspaceId;
    this.storage = storage;
    const loaded = loadSnapshotFromStorage(workspaceId, storage);
    this.snap = loaded.snap;
    this.pendingUpgrade = loaded.pendingUpgrade;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    persistSnapshot(this.snap, this.storage);
    for (const fn of this.listeners) fn();
  }

  getSnapshot(): CarRentalStoreSnapshot {
    return this.snap;
  }

  getPendingUpgrade(): PendingSnapshotUpgrade | null {
    return this.pendingUpgrade;
  }

  /** Explicit confirmation — only path that replaces an older local snapshot with v4 seed. */
  confirmPendingUpgrade(): boolean {
    if (!this.pendingUpgrade) return false;
    this.snap = applyConfirmedUpgrade(this.workspaceId, this.storage);
    this.pendingUpgrade = null;
    for (const fn of this.listeners) fn();
    return true;
  }

  /** Keep existing local snapshot on disk and dismiss the upgrade prompt for this session. */
  cancelPendingUpgrade(): boolean {
    if (!this.pendingUpgrade) return false;
    this.pendingUpgrade = null;
    // Do not rewrite storage — preserved raw older snapshot remains untouched.
    for (const fn of this.listeners) fn();
    return true;
  }

  resetToSeed() {
    this.snap = createSeedSnapshot(this.workspaceId);
    this.pendingUpgrade = null;
    this.emit();
  }

  upsertOwner(input: Omit<VehicleOwner, "id" | "workspaceId" | "createdAt"> & { id?: string }) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        owners: this.snap.owners.map((o) =>
          o.id === input.id ? { ...o, ...input, id: o.id, workspaceId: this.workspaceId } : o,
        ),
      };
    } else {
      const row: VehicleOwner = {
        ...input,
        id: uid("own"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, owners: [...this.snap.owners, row] };
    }
    this.emit();
  }

  upsertVehicle(input: Omit<Vehicle, "id" | "workspaceId" | "createdAt"> & { id?: string }) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        vehicles: this.snap.vehicles.map((v) =>
          v.id === input.id ? { ...v, ...input, id: v.id, workspaceId: this.workspaceId } : v,
        ),
      };
    } else {
      const row: Vehicle = {
        ...input,
        id: uid("veh"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, vehicles: [...this.snap.vehicles, row] };
    }
    this.emit();
  }

  addMaintenanceEvent(input: Omit<MaintenanceEvent, "id" | "workspaceId" | "createdAt">) {
    const row: MaintenanceEvent = {
      ...input,
      id: uid("mnt"),
      workspaceId: this.workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.snap = {
      ...this.snap,
      maintenanceEvents: [...(this.snap.maintenanceEvents ?? []), row],
      vehicles: this.snap.vehicles.map((v) =>
        v.id === input.vehicleId
          ? { ...v, lastServiceDate: input.serviceDate, odometerKm: Math.max(v.odometerKm, input.odometerKm) }
          : v,
      ),
    };
    this.emit();
    return row;
  }

  upsertCustomer(input: Omit<Customer, "id" | "workspaceId" | "createdAt"> & { id?: string }) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        customers: (this.snap.customers ?? []).map((c) =>
          c.id === input.id ? { ...c, ...input, id: c.id, workspaceId: this.workspaceId } : c,
        ),
      };
    } else {
      const row: Customer = {
        ...input,
        id: uid("cus"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, customers: [...(this.snap.customers ?? []), row] };
    }
    this.emit();
  }

  deleteCustomer(id: string): { ok: true } | { ok: false; error: string } {
    const bookings = (this.snap.bookings ?? []).filter(
      (b) => b.customerId === id && b.status !== "Cancelled" && b.status !== "Completed",
    );
    if (bookings.length) {
      return { ok: false, error: "Cannot delete customer with active or reserved bookings." };
    }
    this.snap = { ...this.snap, customers: (this.snap.customers ?? []).filter((c) => c.id !== id) };
    this.emit();
    return { ok: true };
  }

  /**
   * Create/update booking with overlap validation.
   * Does not alter Phase B income/KPI seed records.
   */
  upsertBooking(input: BookingUpsertInput): { ok: true; booking: Booking } | { ok: false; error: string } {
    const validationError = validateBookingUpsert(this.snap, input);
    if (validationError) return { ok: false, error: validationError };

    const vehicle = this.snap.vehicles.find((v) => v.id === input.vehicleId)!;
    const status: BookingStatus = input.status;
    const dailyRate = input.dailyRate || vehicle.dailyRate || 1400;
    const { days, total } = computeBookingPrice(dailyRate, input.startDate, input.endDate);
    const now = new Date().toISOString();

    if (input.id) {
      const existing = (this.snap.bookings ?? []).find((b) => b.id === input.id);
      if (!existing) return { ok: false, error: "Booking not found." };
      const booking: Booking = {
        ...existing,
        ...input,
        id: existing.id,
        code: input.code ?? existing.code,
        workspaceId: this.workspaceId,
        dailyRate,
        days,
        totalAmount: total,
        updatedAt: now,
      };
      this.snap = {
        ...this.snap,
        bookings: (this.snap.bookings ?? []).map((b) => (b.id === booking.id ? booking : b)),
      };
      this.syncVehicleStatusFromBookings(booking.vehicleId);
      this.emit();
      return { ok: true, booking };
    }

    const booking: Booking = {
      id: uid("bk"),
      workspaceId: this.workspaceId,
      code: input.code ?? `BK-${Date.now().toString(36).toUpperCase()}`,
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      startDate: input.startDate,
      endDate: input.endDate,
      startTime: input.startTime || "09:00",
      endTime: input.endTime || "18:00",
      dailyRate,
      days,
      totalAmount: total,
      currency: input.currency || vehicle.currency,
      status,
      notes: input.notes || "",
      createdAt: now,
      updatedAt: now,
    };
    this.snap = { ...this.snap, bookings: [...(this.snap.bookings ?? []), booking] };
    this.syncVehicleStatusFromBookings(booking.vehicleId);
    this.emit();
    return { ok: true, booking };
  }

  cancelBooking(id: string): { ok: true } | { ok: false; error: string } {
    const existing = (this.snap.bookings ?? []).find((b) => b.id === id);
    if (!existing) return { ok: false, error: "Booking not found." };
    if (existing.status === "Cancelled") return { ok: true };
    const result = this.upsertBooking({ ...existing, status: "Cancelled" });
    return result.ok ? { ok: true } : result;
  }

  createRentalAgreementFromBooking(
    bookingId: string,
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const checked = validateCreateFromBooking(this.snap, bookingId);
    if (!checked.ok) return checked;
    const draft = populateAgreementFromBooking(checked.booking, checked.customer, checked.vehicle);
    return this.upsertRentalAgreement(draft);
  }

  upsertRentalAgreement(
    input: AgreementDraftInput & { id?: string; agreementNumber?: string },
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const validationError = validateAgreementUpsert(this.snap, input);
    if (validationError) return { ok: false, error: validationError };
    const now = new Date().toISOString();

    if (input.id) {
      const existing = (this.snap.rentalAgreements ?? []).find((a) => a.id === input.id);
      if (!existing) return { ok: false, error: "Rental agreement not found." };
      if (!canEditAgreement(existing.status)) {
        return { ok: false, error: `Agreement ${existing.agreementNumber} is ${existing.status} and cannot be edited.` };
      }
      const agreement: CustomerRentalAgreement = {
        ...existing,
        ...input,
        id: existing.id,
        agreementNumber: input.agreementNumber ?? existing.agreementNumber,
        workspaceId: this.workspaceId,
        status: existing.status === "Rejected" ? "Draft" : existing.status,
        approvalStatus: existing.status === "Rejected" ? "NotSubmitted" : existing.approvalStatus,
        updatedAt: now,
        activityHistory: [
          ...existing.activityHistory,
          buildActivity(
            "Updated",
            "Demo user",
            existing.status === "Rejected" ? "Edited after rejection — returned to Draft" : "Draft terms updated",
            existing.status,
            existing.status === "Rejected" ? "Draft" : existing.status,
          ),
        ],
      };
      this.snap = {
        ...this.snap,
        rentalAgreements: (this.snap.rentalAgreements ?? []).map((a) =>
          a.id === agreement.id ? agreement : a,
        ),
      };
      this.emit();
      return { ok: true, agreement };
    }

    const agreement: CustomerRentalAgreement = {
      id: uid("ra"),
      workspaceId: this.workspaceId,
      agreementNumber: input.agreementNumber ?? `CRA-${Date.now().toString(36).toUpperCase()}`,
      bookingId: input.bookingId,
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      issueDate: DEMO_AS_OF_DATE,
      startDate: input.startDate,
      endDate: input.endDate,
      rentalRate: input.rentalRate,
      rentalDurationDays: input.rentalDurationDays,
      totalRentalAmount: input.totalRentalAmount,
      currency: input.currency,
      mileageAllowance: input.mileageAllowance ?? "",
      fuelPolicy: input.fuelPolicy ?? "",
      depositTerms: input.depositTerms ?? "",
      lateReturnTerms: input.lateReturnTerms ?? "",
      damageTerms: input.damageTerms ?? "",
      insuranceTerms: input.insuranceTerms ?? "",
      cancellationTerms: input.cancellationTerms ?? "",
      additionalTerms: input.additionalTerms ?? "",
      companyLegalName: input.companyLegalName ?? "",
      companyAddress: input.companyAddress ?? "",
      companyPhone: input.companyPhone ?? "",
      companyEmail: input.companyEmail ?? "",
      customerSnapshotName: input.customerSnapshotName ?? "",
      customerSnapshotPhone: input.customerSnapshotPhone ?? "",
      customerSnapshotEmail: input.customerSnapshotEmail ?? "",
      customerSnapshotAddress: input.customerSnapshotAddress ?? "",
      vehicleSnapshotLabel: input.vehicleSnapshotLabel ?? "",
      vehicleSnapshotRegistration: input.vehicleSnapshotRegistration ?? "",
      status: "Draft",
      approvalStatus: "NotSubmitted",
      approverName: "",
      approvedAt: null,
      rejectionReason: "",
      approvalComments: "",
      activityHistory: [
        buildActivity("Created", "Demo user", "Agreement created from booking", undefined, "Draft"),
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.snap = {
      ...this.snap,
      rentalAgreements: [...(this.snap.rentalAgreements ?? []), agreement],
    };
    this.emit();
    return { ok: true, agreement };
  }

  submitRentalAgreement(
    id: string,
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const existing = (this.snap.rentalAgreements ?? []).find((a) => a.id === id);
    if (!existing) return { ok: false, error: "Rental agreement not found." };
    if (!canSubmitForApproval(existing.status)) {
      return { ok: false, error: `Cannot submit agreement in status ${existing.status}.` };
    }
    const agreement: CustomerRentalAgreement = {
      ...existing,
      status: "PendingApproval",
      approvalStatus: "Pending",
      rejectionReason: "",
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildActivity("Submitted", "Demo user", "Submitted for demo approval", existing.status, "PendingApproval"),
      ],
    };
    this.snap = {
      ...this.snap,
      rentalAgreements: (this.snap.rentalAgreements ?? []).map((a) => (a.id === id ? agreement : a)),
    };
    this.emit();
    return { ok: true, agreement };
  }

  approveRentalAgreement(
    id: string,
    input: { approverName: string; comments?: string },
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const existing = (this.snap.rentalAgreements ?? []).find((a) => a.id === id);
    if (!existing) return { ok: false, error: "Rental agreement not found." };
    if (!canApproveOrReject(existing.status)) {
      return { ok: false, error: `Cannot approve agreement in status ${existing.status}.` };
    }
    if (!input.approverName.trim()) return { ok: false, error: "Approver name is required." };
    const next = nextStatusAfterApproval(existing.startDate, existing.endDate);
    const now = new Date().toISOString();
    const agreement: CustomerRentalAgreement = {
      ...existing,
      status: next,
      approvalStatus: "Approved",
      approverName: input.approverName.trim(),
      approvedAt: now,
      approvalComments: input.comments?.trim() || "",
      rejectionReason: "",
      updatedAt: now,
      activityHistory: [
        ...existing.activityHistory,
        buildActivity(
          "Approved",
          input.approverName.trim(),
          input.comments?.trim() || "Demo approval recorded (not a legal e-signature)",
          existing.status,
          next,
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      rentalAgreements: (this.snap.rentalAgreements ?? []).map((a) => (a.id === id ? agreement : a)),
    };
    this.emit();
    return { ok: true, agreement };
  }

  rejectRentalAgreement(
    id: string,
    input: { approverName: string; reason: string },
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const existing = (this.snap.rentalAgreements ?? []).find((a) => a.id === id);
    if (!existing) return { ok: false, error: "Rental agreement not found." };
    if (!canApproveOrReject(existing.status)) {
      return { ok: false, error: `Cannot reject agreement in status ${existing.status}.` };
    }
    if (!input.approverName.trim()) return { ok: false, error: "Approver name is required." };
    if (!input.reason.trim()) return { ok: false, error: "Rejection reason is required." };
    const now = new Date().toISOString();
    const agreement: CustomerRentalAgreement = {
      ...existing,
      status: "Rejected",
      approvalStatus: "Rejected",
      approverName: input.approverName.trim(),
      approvedAt: null,
      rejectionReason: input.reason.trim(),
      approvalComments: "",
      updatedAt: now,
      activityHistory: [
        ...existing.activityHistory,
        buildActivity(
          "Rejected",
          input.approverName.trim(),
          input.reason.trim(),
          existing.status,
          "Rejected",
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      rentalAgreements: (this.snap.rentalAgreements ?? []).map((a) => (a.id === id ? agreement : a)),
    };
    this.emit();
    return { ok: true, agreement };
  }

  cancelRentalAgreement(
    id: string,
    note = "Cancelled in demo",
  ): { ok: true; agreement: CustomerRentalAgreement } | { ok: false; error: string } {
    const existing = (this.snap.rentalAgreements ?? []).find((a) => a.id === id);
    if (!existing) return { ok: false, error: "Rental agreement not found." };
    if (existing.status === "Cancelled") return { ok: true, agreement: existing };
    if (existing.status === "Completed" || existing.status === "Expired") {
      return { ok: false, error: `Cannot cancel a ${existing.status.toLowerCase()} agreement.` };
    }
    const agreement: CustomerRentalAgreement = {
      ...existing,
      status: "Cancelled",
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildActivity("Cancelled", "Demo user", note, existing.status, "Cancelled"),
      ],
    };
    this.snap = {
      ...this.snap,
      rentalAgreements: (this.snap.rentalAgreements ?? []).map((a) => (a.id === id ? agreement : a)),
    };
    this.emit();
    return { ok: true, agreement };
  }

  private syncVehicleStatusFromBookings(vehicleId: string) {
    const vehicle = this.snap.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle || vehicle.ownershipType !== "CompanyOwned") return;
    // Maintenance / Inactive stay unavailable; deriveVehicleStatusFromBookings preserves them.
    const status = deriveVehicleStatusFromBookings(
      vehicle,
      this.snap.bookings ?? [],
      DEMO_AS_OF_DATE,
    );
    if (status === vehicle.status) return;
    this.snap = {
      ...this.snap,
      vehicles: this.snap.vehicles.map((v) => (v.id === vehicleId ? { ...v, status } : v)),
    };
  }

  upsertAgreement(
    input: Omit<OwnerRentAgreement, "id" | "workspaceId" | "createdAt"> & { id?: string },
  ) {
    const now = new Date().toISOString();
    if (input.id) {
      this.snap = {
        ...this.snap,
        agreements: this.snap.agreements.map((a) =>
          a.id === input.id ? { ...a, ...input, id: a.id, workspaceId: this.workspaceId } : a,
        ),
      };
    } else {
      const row: OwnerRentAgreement = {
        ...input,
        id: uid("agr"),
        workspaceId: this.workspaceId,
        createdAt: now,
      };
      this.snap = { ...this.snap, agreements: [...this.snap.agreements, row] };
    }
    this.emit();
  }

  addExpense(input: Omit<VehicleExpense, "id" | "workspaceId" | "createdAt">) {
    const row: VehicleExpense = {
      ...input,
      id: uid("exp"),
      workspaceId: this.workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.snap = { ...this.snap, expenses: [...this.snap.expenses, row] };
    this.emit();
    return row;
  }

  /** Phase E — create an extraction job from a sample invoice (no upload required). */
  startSampleInvoiceExtraction(
    sampleId: SampleInvoiceId,
  ): { ok: true; record: InvoiceExtractionRecord } | { ok: false; error: string } {
    const sample = SAMPLE_INVOICES.find((s) => s.id === sampleId);
    if (!sample) return { ok: false, error: "Unknown sample invoice." };
    const now = new Date().toISOString();
    const record: InvoiceExtractionRecord = {
      id: uid("ix"),
      workspaceId: this.workspaceId,
      code: `IX-${Date.now().toString(36).toUpperCase()}`,
      status: "Uploaded",
      sampleId: sample.id,
      fileName: sample.fileName,
      mimeType: sample.mimeType,
      fileSizeBytes: 120_000 + SAMPLE_INVOICES.findIndex((s) => s.id === sampleId) * 17_000,
      blobKey: null,
      ...emptyExtractionFields(),
      savedExpenseId: null,
      activityHistory: [
        buildExtractionActivity("Uploaded", "Demo user", `Sample invoice loaded · ${sample.title}`, undefined, "Uploaded"),
      ],
      createdAt: now,
      updatedAt: now,
      extractedAt: null,
      reviewedAt: null,
      savedAt: null,
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: [...(this.snap.invoiceExtractions ?? []), record],
    };
    this.emit();
    return { ok: true, record };
  }

  registerUploadedInvoice(meta: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    blobKey: string | null;
  }): { ok: true; record: InvoiceExtractionRecord } | { ok: false; error: string } {
    const err = validateUploadFile({
      name: meta.fileName,
      type: meta.mimeType,
      size: meta.fileSizeBytes,
    });
    if (err) return { ok: false, error: err };
    const sampleId = resolveSampleIdFromFileName(meta.fileName);
    const now = new Date().toISOString();
    const record: InvoiceExtractionRecord = {
      id: uid("ix"),
      workspaceId: this.workspaceId,
      code: `IX-${Date.now().toString(36).toUpperCase()}`,
      status: "Uploaded",
      sampleId,
      fileName: meta.fileName,
      mimeType: meta.mimeType,
      fileSizeBytes: meta.fileSizeBytes,
      blobKey: meta.blobKey,
      ...emptyExtractionFields(),
      savedExpenseId: null,
      activityHistory: [
        buildExtractionActivity(
          "Uploaded",
          "Demo user",
          sampleId
            ? `Upload accepted · matched demo sample ${sampleId}`
            : "Upload accepted · no sample match (extraction will stay blank until a sample is chosen)",
          undefined,
          "Uploaded",
        ),
      ],
      createdAt: now,
      updatedAt: now,
      extractedAt: null,
      reviewedAt: null,
      savedAt: null,
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: [...(this.snap.invoiceExtractions ?? []), record],
    };
    this.emit();
    return { ok: true, record };
  }

  runSimulatedExtraction(
    id: string,
  ): { ok: true; record: InvoiceExtractionRecord } | { ok: false; error: string } {
    const existing = (this.snap.invoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction record not found." };
    if (existing.status === "Saved") return { ok: false, error: "Already saved — open a new extraction." };
    const sampleId = (existing.sampleId as SampleInvoiceId | null) ?? resolveSampleIdFromFileName(existing.fileName);
    if (!sampleId) {
      return {
        ok: false,
        error: "No demo sample match for this file. Use a sample invoice for reliable simulated extraction.",
      };
    }
    const sample = getSample(sampleId);
    const extracted = simulateExtraction(sample, this.snap.vehicles);
    const needsReview = deriveNeedsReview(extracted as InvoiceExtractionRecord);
    const toStatus = nextStatusAfterExtract(needsReview);
    const now = new Date().toISOString();
    const record: InvoiceExtractionRecord = {
      ...existing,
      ...extracted,
      sampleId,
      status: toStatus,
      extractedAt: now,
      updatedAt: now,
      activityHistory: [
        ...existing.activityHistory,
        buildExtractionActivity(
          "Extracted",
          "Simulated extractor",
          `${SIMULATED_EXTRACTION_LABEL} · ${sample.title}`,
          existing.status,
          toStatus,
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: (this.snap.invoiceExtractions ?? []).map((r) => (r.id === id ? record : r)),
    };
    this.emit();
    return { ok: true, record };
  }

  updateInvoiceExtractionFields(
    id: string,
    patch: Partial<{
      supplierName: string;
      supplierGstin: string;
      supplierAddress: string;
      invoiceNumber: string;
      invoiceDate: string;
      dueDate: string;
      vehicleRegistration: string;
      vehicleId: string;
      vehicleLabel: string;
      category: ExpenseCategory | "";
      description: string;
      taxableAmount: number;
      cgst: number;
      sgst: number;
      igst: number;
      totalGst: number;
      invoiceTotal: number;
      paymentStatus: string;
    }>,
  ): { ok: true; record: InvoiceExtractionRecord } | { ok: false; error: string } {
    const existing = (this.snap.invoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction record not found." };
    if (existing.status === "Saved" || existing.status === "Rejected") {
      return { ok: false, error: `Cannot edit a ${existing.status.toLowerCase()} extraction.` };
    }
    const touch = <T,>(prev: ExtractedField<T>, next: T | undefined): ExtractedField<T> => {
      if (next === undefined) return prev;
      const corrected = next !== prev.value;
      return {
        value: next,
        confidence: prev.confidence,
        reviewStatus: corrected ? "Corrected" : prev.reviewStatus === "Unreviewed" ? "Accepted" : prev.reviewStatus,
        uncertain: corrected ? false : prev.uncertain,
      };
    };
    const vehicle =
      patch.vehicleId !== undefined
        ? this.snap.vehicles.find((v) => v.id === patch.vehicleId)
        : undefined;
    let taxable = patch.taxableAmount ?? existing.taxableAmount.value;
    let cgst = patch.cgst ?? existing.cgst.value;
    let sgst = patch.sgst ?? existing.sgst.value;
    let igst = patch.igst ?? existing.igst.value;
    const totalGst =
      patch.totalGst !== undefined
        ? patch.totalGst
        : patch.cgst !== undefined || patch.sgst !== undefined || patch.igst !== undefined
          ? round2(cgst + sgst + igst)
          : existing.totalGst.value;
    const invoiceTotal =
      patch.invoiceTotal !== undefined
        ? patch.invoiceTotal
        : patch.taxableAmount !== undefined || patch.totalGst !== undefined || patch.cgst !== undefined
          ? round2(taxable + totalGst)
          : existing.invoiceTotal.value;

    const record: InvoiceExtractionRecord = {
      ...existing,
      supplierName: touch(existing.supplierName, patch.supplierName),
      supplierGstin: touch(existing.supplierGstin, patch.supplierGstin),
      supplierAddress: touch(existing.supplierAddress, patch.supplierAddress),
      invoiceNumber: touch(existing.invoiceNumber, patch.invoiceNumber),
      invoiceDate: touch(existing.invoiceDate, patch.invoiceDate),
      dueDate: touch(existing.dueDate, patch.dueDate),
      vehicleRegistration: touch(existing.vehicleRegistration, patch.vehicleRegistration),
      vehicleId: touch(existing.vehicleId, patch.vehicleId),
      vehicleLabel: touch(
        existing.vehicleLabel,
        patch.vehicleLabel ??
          (vehicle ? `${vehicle.code} · ${vehicle.make} ${vehicle.model}` : undefined),
      ),
      category: touch(existing.category, patch.category),
      description: touch(existing.description, patch.description),
      taxableAmount: touch(existing.taxableAmount, patch.taxableAmount ?? taxable),
      cgst: touch(existing.cgst, patch.cgst ?? cgst),
      sgst: touch(existing.sgst, patch.sgst ?? sgst),
      igst: touch(existing.igst, patch.igst ?? igst),
      totalGst: touch(existing.totalGst, totalGst),
      invoiceTotal: touch(existing.invoiceTotal, invoiceTotal),
      paymentStatus: touch(existing.paymentStatus, patch.paymentStatus),
      status: existing.status === "Uploaded" || existing.status === "ExtractionPending" ? existing.status : "Reviewed",
      reviewedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildExtractionActivity("Reviewed", "Demo user", "Human review corrections applied", existing.status, "Reviewed"),
      ],
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: (this.snap.invoiceExtractions ?? []).map((r) => (r.id === id ? record : r)),
    };
    this.emit();
    return { ok: true, record };
  }

  saveExtractionAsExpense(
    id: string,
  ): { ok: true; record: InvoiceExtractionRecord; expense: VehicleExpense } | { ok: false; error: string } {
    const existing = (this.snap.invoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction record not found." };
    if (existing.status === "Saved" || existing.savedExpenseId || expenseAlreadyLinked(this.snap, id)) {
      return { ok: false, error: "Expense already saved for this extraction (duplicate prevented)." };
    }
    const issues = validateBeforeSave({
      supplierName: existing.supplierName.value,
      invoiceNumber: existing.invoiceNumber.value,
      invoiceDate: existing.invoiceDate.value,
      vehicleId: existing.vehicleId.value,
      category: String(existing.category.value),
      taxableAmount: existing.taxableAmount.value,
      cgst: existing.cgst.value,
      sgst: existing.sgst.value,
      igst: existing.igst.value,
      totalGst: existing.totalGst.value,
      invoiceTotal: existing.invoiceTotal.value,
    });
    if (issues.length) return { ok: false, error: issues.map((i) => i.message).join(" ") };
    const vehicle = this.snap.vehicles.find((v) => v.id === existing.vehicleId.value);
    if (!vehicle || vehicle.ownershipType !== "CompanyOwned") {
      return { ok: false, error: "Allocate the invoice to a company-owned vehicle before saving." };
    }
    const expense = this.addExpense({
      vehicleId: vehicle.id,
      category: existing.category.value as ExpenseCategory,
      amount: existing.invoiceTotal.value,
      currency: existing.currency,
      incurredOn: existing.invoiceDate.value,
      vendor: existing.supplierName.value,
      description: `${existing.invoiceNumber.value} · ${existing.description.value}`.slice(0, 180),
      invoiceNumber: existing.invoiceNumber.value,
      taxableAmount: existing.taxableAmount.value,
      cgst: existing.cgst.value,
      sgst: existing.sgst.value,
      igst: existing.igst.value,
      sourceExtractionId: existing.id,
    });
    const now = new Date().toISOString();
    const record: InvoiceExtractionRecord = {
      ...existing,
      status: "Saved",
      savedExpenseId: expense.id,
      savedAt: now,
      updatedAt: now,
      activityHistory: [
        ...existing.activityHistory,
        buildExtractionActivity(
          "Saved",
          "Demo user",
          `Saved expense ${expense.id} · ${vehicle.code}`,
          existing.status,
          "Saved",
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: (this.snap.invoiceExtractions ?? []).map((r) => (r.id === id ? record : r)),
    };
    this.emit();
    return { ok: true, record, expense };
  }

  rejectInvoiceExtraction(
    id: string,
    reason: string,
  ): { ok: true; record: InvoiceExtractionRecord } | { ok: false; error: string } {
    const existing = (this.snap.invoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction record not found." };
    if (existing.status === "Saved") return { ok: false, error: "Cannot reject a saved extraction." };
    if (!reason.trim()) return { ok: false, error: "Rejection reason is required." };
    const record: InvoiceExtractionRecord = {
      ...existing,
      status: "Rejected",
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildExtractionActivity("Rejected", "Demo user", reason.trim(), existing.status, "Rejected"),
      ],
    };
    this.snap = {
      ...this.snap,
      invoiceExtractions: (this.snap.invoiceExtractions ?? []).map((r) => (r.id === id ? record : r)),
    };
    this.emit();
    return { ok: true, record };
  }

  addIncome(input: Omit<VehicleIncomeEntry, "id" | "workspaceId" | "createdAt">) {
    const row: VehicleIncomeEntry = {
      ...input,
      id: uid("inc"),
      workspaceId: this.workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.snap = { ...this.snap, income: [...this.snap.income, row] };
    this.emit();
  }

  // ─── Phase F — Rental billing / AR / collections / notifications ─────────────

  private nextInvoiceNumber(): string {
    const existing = (this.snap.rentalInvoices ?? []).map((i) => i.invoiceNumber);
    let max = 0;
    for (const n of existing) {
      const m = n.match(/CR-2026-(\d+)/i);
      if (m) max = Math.max(max, Number(m[1]));
    }
    return `CR-2026-${String(max + 1).padStart(3, "0")}`;
  }

  private nextReceiptNumber(): string {
    const existing = (this.snap.customerPayments ?? []).map((p) => p.receiptNumber);
    let max = 100;
    for (const n of existing) {
      const m = n.match(/RCT-2026-(\d+)/i);
      if (m) max = Math.max(max, Number(m[1]));
    }
    return `RCT-2026-${String(max + 1).padStart(3, "0")}`;
  }

  private refreshInvoiceStatuses() {
    const payments = this.snap.customerPayments ?? [];
    const allocations = this.snap.paymentAllocations ?? [];
    this.snap = {
      ...this.snap,
      rentalInvoices: (this.snap.rentalInvoices ?? []).map((inv) => {
        if (inv.status === "Cancelled" || inv.status === "Draft" || inv.status === "PendingReview") return inv;
        const d = deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE);
        if (d.lifecycleStatus === inv.status) return inv;
        return { ...inv, status: d.lifecycleStatus, updatedAt: new Date().toISOString() };
      }),
    };
  }

  createRentalInvoice(input: {
    customerId: string;
    vehicleId: string;
    bookingId?: string | null;
    agreementId?: string | null;
    invoiceNumber?: string;
    invoiceDate: string;
    dueDate: string;
    rentalStart: string;
    rentalEnd: string;
    lineItems: Omit<RentalInvoiceLineItem, "id">[];
    taxableAmount: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalAmount: number;
    paymentTerms?: string;
    notes?: string;
    source?: RentalInvoice["source"];
    sourceExtractionId?: string | null;
    documentBlobKey?: string | null;
    billingAddress?: string;
    customerGstin?: string;
    status?: Extract<RentalInvoiceStatus, "Draft" | "PendingReview" | "Approved" | "Issued">;
  }): { ok: true; invoice: RentalInvoice } | { ok: false; error: string } {
    const customer = (this.snap.customers ?? []).find((c) => c.id === input.customerId);
    const vehicle = this.snap.vehicles.find((v) => v.id === input.vehicleId);
    if (!customer) return { ok: false, error: "Customer not found." };
    if (!vehicle || vehicle.ownershipType !== "CompanyOwned") {
      return { ok: false, error: "Select a company-owned vehicle." };
    }
    const gst = validateGstArithmetic({
      taxableAmount: input.taxableAmount,
      cgst: input.cgst,
      sgst: input.sgst,
      igst: input.igst,
      totalAmount: input.totalAmount,
    });
    if (!gst.ok) return gst;

    const invoiceNumber = (input.invoiceNumber ?? this.nextInvoiceNumber()).trim();
    const dup = (this.snap.rentalInvoices ?? []).find(
      (i) => i.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase() && i.status !== "Cancelled",
    );
    if (dup) return { ok: false, error: `Duplicate invoice number ${dup.invoiceNumber}.` };

    const booking = input.bookingId
      ? (this.snap.bookings ?? []).find((b) => b.id === input.bookingId) ?? null
      : null;
    const rentalCharges = round2(
      input.lineItems.filter((l) => l.type === "Rental" || l.type === "Extension").reduce((s, l) => s + l.amount, 0),
    );
    const additionalCharges = round2(
      input.lineItems
        .filter((l) => l.type !== "Rental" && l.type !== "Extension" && l.type !== "Discount")
        .reduce((s, l) => s + l.amount, 0),
    );
    const discountAmount = round2(
      input.lineItems.filter((l) => l.type === "Discount").reduce((s, l) => s + Math.abs(l.amount), 0),
    );
    const status = input.status ?? "Issued";
    const invoice: RentalInvoice = {
      id: uid("rinv"),
      workspaceId: this.workspaceId,
      invoiceNumber,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      billingPeriod: PHASE_F_BILLING_PERIOD,
      customerId: customer.id,
      customerName: customer.name,
      customerGstin: input.customerGstin ?? customer.taxId ?? "",
      billingAddress:
        input.billingAddress ??
        [customer.addressLine1, customer.city, customer.state, customer.postalCode]
          .filter(Boolean)
          .join(", "),
      vehicleId: vehicle.id,
      vehicleRegistration: vehicle.registrationNumber,
      vehicleLabel: `${vehicle.make} ${vehicle.model}`,
      bookingId: booking?.id ?? null,
      bookingCode: booking?.code ?? "",
      agreementId: input.agreementId ?? null,
      rentalStart: input.rentalStart,
      rentalEnd: input.rentalEnd,
      lineItems: input.lineItems.map((l, idx) => ({ ...l, id: uid(`rli${idx}`) })),
      rentalCharges,
      additionalCharges,
      discountAmount,
      taxableAmount: input.taxableAmount,
      cgst: input.cgst,
      sgst: input.sgst,
      igst: input.igst,
      totalAmount: input.totalAmount,
      creditAdjustments: 0,
      currency: "INR",
      paymentTerms: input.paymentTerms ?? "Net 10 days",
      status,
      source: input.source ?? (booking ? "FromBooking" : "Manual"),
      sourceExtractionId: input.sourceExtractionId ?? null,
      documentBlobKey: input.documentBlobKey ?? null,
      notes: input.notes ?? "",
      reviewedBy: status === "Draft" ? null : "Demo user",
      approvedBy: status === "Approved" || status === "Issued" ? "Demo user" : null,
      approvedAt: status === "Approved" || status === "Issued" ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.snap = {
      ...this.snap,
      rentalInvoices: [...(this.snap.rentalInvoices ?? []), invoice],
    };
    if (status === "Issued" || status === "Approved") {
      this.queueInvoiceNotification(invoice, "InvoiceIssued");
    }
    this.emit();
    return { ok: true, invoice };
  }

  createInvoiceFromBooking(
    bookingId: string,
  ): { ok: true; invoice: RentalInvoice } | { ok: false; error: string } {
    const booking = (this.snap.bookings ?? []).find((b) => b.id === bookingId);
    if (!booking) return { ok: false, error: "Booking not found." };
    if (booking.status === "Cancelled" || booking.status === "Draft") {
      return { ok: false, error: "Booking is not eligible for billing." };
    }
    const duplicate = (this.snap.rentalInvoices ?? []).find(
      (i) => i.bookingId === bookingId && i.status !== "Cancelled",
    );
    if (duplicate) {
      return { ok: false, error: `Booking already billed on ${duplicate.invoiceNumber}.` };
    }
    const taxable = round2(booking.totalAmount);
    const cgst = round2(taxable * 0.09);
    const sgst = round2(taxable * 0.09);
    const total = round2(taxable + cgst + sgst);
    const agreementId =
      (this.snap.rentalAgreements ?? []).find((a) => a.bookingId === bookingId)?.id ?? null;
    return this.createRentalInvoice({
      customerId: booking.customerId,
      vehicleId: booking.vehicleId,
      bookingId: booking.id,
      agreementId,
      invoiceDate: PHASE_F_AS_OF_DATE,
      dueDate: "2026-12-14",
      rentalStart: booking.startDate,
      rentalEnd: booking.endDate,
      lineItems: [
        {
          type: "Rental",
          description: `Rental ${booking.startDate} – ${booking.endDate}`,
          quantity: booking.days,
          unitRate: booking.dailyRate,
          amount: taxable,
        },
      ],
      taxableAmount: taxable,
      cgst,
      sgst,
      igst: 0,
      totalAmount: total,
      status: "Issued",
      notes: "Generated from booking",
    });
  }

  recordCustomerPayment(input: {
    customerId: string;
    paymentDate: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    remarks?: string;
    allocations: { invoiceId: string; amount: number }[];
  }): { ok: true; payment: CustomerPayment } | { ok: false; error: string } {
    const customer = (this.snap.customers ?? []).find((c) => c.id === input.customerId);
    if (!customer) return { ok: false, error: "Customer not found." };
    if (!(input.amount > 0)) return { ok: false, error: "Payment amount must be positive." };
    const allocSum = round2(input.allocations.reduce((s, a) => s + a.amount, 0));
    if (allocSum - input.amount > 0.009) {
      return { ok: false, error: "Allocations exceed payment amount." };
    }
    if (input.reference.trim()) {
      const dup = (this.snap.customerPayments ?? []).find(
        (p) => p.reference === input.reference.trim() && p.status === "Posted",
      );
      if (dup) return { ok: false, error: "Duplicate payment reference." };
    }

    const payments = this.snap.customerPayments ?? [];
    const allocations = this.snap.paymentAllocations ?? [];
    for (const a of input.allocations) {
      const inv = (this.snap.rentalInvoices ?? []).find((i) => i.id === a.invoiceId);
      if (!inv) return { ok: false, error: "Invoice not found for allocation." };
      if (inv.customerId !== customer.id) {
        return { ok: false, error: "Cannot allocate payment to another customer's invoice." };
      }
      const outstanding = invoiceOutstanding(inv, allocations, payments);
      if (a.amount - outstanding > 0.009) {
        return { ok: false, error: `Allocation exceeds outstanding on ${inv.invoiceNumber}.` };
      }
    }

    const payment: CustomerPayment = {
      id: uid("cpay"),
      workspaceId: this.workspaceId,
      receiptNumber: this.nextReceiptNumber(),
      customerId: customer.id,
      customerName: customer.name,
      paymentDate: input.paymentDate,
      amount: round2(input.amount),
      currency: "INR",
      method: input.method,
      reference: input.reference.trim(),
      remarks: input.remarks ?? "",
      status: "Posted",
      createdAt: new Date().toISOString(),
    };
    const newAllocs: PaymentAllocation[] = input.allocations.map((a) => ({
      id: uid("alloc"),
      workspaceId: this.workspaceId,
      paymentId: payment.id,
      invoiceId: a.invoiceId,
      amount: round2(a.amount),
      createdAt: new Date().toISOString(),
    }));

    this.snap = {
      ...this.snap,
      customerPayments: [...payments, payment],
      paymentAllocations: [...allocations, ...newAllocs],
    };
    this.refreshInvoiceStatuses();

    for (const a of newAllocs) {
      const inv = (this.snap.rentalInvoices ?? []).find((i) => i.id === a.invoiceId);
      if (!inv) continue;
      const outstanding = invoiceOutstanding(
        inv,
        this.snap.paymentAllocations ?? [],
        this.snap.customerPayments ?? [],
      );
      this.queueInvoiceNotification(
        inv,
        outstanding <= 0.009 ? "FullySettled" : "PartialPayment",
        a.amount,
        outstanding,
      );
    }

    this.emit();
    return { ok: true, payment };
  }

  private queueInvoiceNotification(
    invoice: RentalInvoice,
    eventType: NotificationEventType,
    paymentAmount?: number,
    outstandingOverride?: number,
  ) {
    const templates = this.snap.notificationTemplates ?? [];
    const template =
      templates.find((t) => t.eventType === eventType && t.enabled) ??
      templates.find((t) => t.eventType === eventType);
    const channel: NotificationChannel = template?.channel ?? "WhatsApp";
    const customer = (this.snap.customers ?? []).find((c) => c.id === invoice.customerId);
    const recipient =
      channel === "Email"
        ? customer?.email || "accounts@customer.example"
        : customer?.phone || "+91 00000 00000";
    const outstanding =
      outstandingOverride ??
      invoiceOutstanding(
        invoice,
        this.snap.paymentAllocations ?? [],
        this.snap.customerPayments ?? [],
      );
    const vars = invoiceNotificationVars(invoice, outstanding, paymentAmount);
    const dedupeKey = notificationDedupeKey(
      eventType,
      invoice.customerId,
      invoice.id,
      eventType === "InvoiceIssued" ? "issued" : PHASE_F_AS_OF_DATE,
    );
    if ((this.snap.customerNotifications ?? []).some((n) => n.dedupeKey === dedupeKey)) return;

    const delivery = simulateDelivery(recipient);
    const body = template
      ? renderTemplate(template.body, vars)
      : `Dear ${invoice.customerName}, update for ${invoice.invoiceNumber}.`;
    const subject = template ? renderTemplate(template.subject, vars) : invoice.invoiceNumber;
    const note: CustomerNotification = {
      id: uid("cnotif"),
      workspaceId: this.workspaceId,
      eventType,
      channel,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      recipient,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      bookingId: invoice.bookingId,
      subject,
      body,
      status: delivery.status,
      retryCount: 0,
      errorDetails: delivery.errorDetails,
      dedupeKey,
      createdAt: new Date().toISOString(),
      sentAt: delivery.sentAt,
    };
    this.snap = {
      ...this.snap,
      customerNotifications: [...(this.snap.customerNotifications ?? []), note],
    };
  }

  retryNotification(
    id: string,
  ): { ok: true; notification: CustomerNotification } | { ok: false; error: string } {
    const existing = (this.snap.customerNotifications ?? []).find((n) => n.id === id);
    if (!existing) return { ok: false, error: "Notification not found." };
    if (existing.status === "SentSimulated") {
      return { ok: false, error: "Already sent (simulated)." };
    }
    const delivery = simulateDelivery(existing.recipient);
    const notification: CustomerNotification = {
      ...existing,
      status: delivery.status,
      errorDetails: delivery.errorDetails,
      sentAt: delivery.sentAt,
      retryCount: existing.retryCount + 1,
    };
    this.snap = {
      ...this.snap,
      customerNotifications: (this.snap.customerNotifications ?? []).map((n) =>
        n.id === id ? notification : n,
      ),
    };
    this.emit();
    return { ok: true, notification };
  }

  runCollectionAgent(): CollectionAgentInvestigation[] {
    const payments = this.snap.customerPayments ?? [];
    const allocations = this.snap.paymentAllocations ?? [];
    const created: CollectionAgentInvestigation[] = [];
    const existing = this.snap.collectionInvestigations ?? [];

    for (const inv of this.snap.rentalInvoices ?? []) {
      if (inv.status === "Cancelled" || inv.status === "Draft" || inv.status === "PendingReview") continue;
      const d = deriveInvoicePaymentFields(inv, allocations, payments, PHASE_F_AS_OF_DATE);
      if (d.outstanding <= 0) continue;
      if (d.collectionStatus !== "Overdue" && d.collectionStatus !== "PartiallyPaid") continue;
      if (existing.some((e) => e.invoiceId === inv.id && e.status !== "Dismissed")) continue;

      const priority =
        d.daysOverdue >= 15 ? "Critical" : d.daysOverdue >= 7 ? "High" : d.collectionStatus === "PartiallyPaid" ? "Medium" : "High";
      const row: CollectionAgentInvestigation = {
        id: uid("cai"),
        workspaceId: this.workspaceId,
        customerId: inv.customerId,
        customerName: inv.customerName,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        outstanding: d.outstanding,
        dueDate: inv.dueDate,
        daysOverdue: d.daysOverdue,
        priority,
        reason:
          d.collectionStatus === "PartiallyPaid"
            ? "Partial payment received; balance still outstanding"
            : "Invoice unpaid past due date",
        evidence: [
          `Invoice ${inv.invoiceNumber} · total ₹${inv.totalAmount.toLocaleString("en-IN")}`,
          `Received ₹${d.amountReceived.toLocaleString("en-IN")} · outstanding ₹${d.outstanding.toLocaleString("en-IN")}`,
          `Due ${inv.dueDate} · ${d.daysOverdue} day(s) overdue as of ${PHASE_F_AS_OF_DATE}`,
        ],
        recommendedAction:
          d.daysOverdue >= 15
            ? "Escalate to finance manager and send overdue WhatsApp + email"
            : "Send overdue reminder and follow up in 3 days",
        draftWhatsApp: `Dear ${inv.customerName},\n\n₹${d.outstanding.toLocaleString("en-IN")} remains outstanding against ${inv.invoiceNumber}. Kindly arrange payment.\n\nGnanova Car Rental.`,
        draftEmail: `Dear ${inv.customerName},\n\nPlease clear outstanding ₹${d.outstanding.toLocaleString("en-IN")} on ${inv.invoiceNumber}.\n\nGnanova Car Rental.`,
        confidenceNote: "Rule-based simulated agent — not a live LLM",
        status: "Recommended",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      created.push(row);
    }

    if (created.length) {
      this.snap = {
        ...this.snap,
        collectionInvestigations: [...existing, ...created],
      };
      this.emit();
    }
    return created;
  }

  approveCollectionRecommendation(
    id: string,
  ): { ok: true } | { ok: false; error: string } {
    const row = (this.snap.collectionInvestigations ?? []).find((r) => r.id === id);
    if (!row) return { ok: false, error: "Investigation not found." };
    const invoice = (this.snap.rentalInvoices ?? []).find((i) => i.id === row.invoiceId);
    if (!invoice) return { ok: false, error: "Linked invoice missing." };
    this.queueInvoiceNotification(invoice, "Overdue");
    this.snap = {
      ...this.snap,
      collectionInvestigations: (this.snap.collectionInvestigations ?? []).map((r) =>
        r.id === id
          ? { ...r, status: "Approved", updatedAt: new Date().toISOString() }
          : r,
      ),
    };
    this.emit();
    return { ok: true };
  }

  // Customer invoice intelligence
  startCustomerSampleExtraction(
    sampleId: CustomerSampleId,
  ): { ok: true; record: CustomerInvoiceExtraction } | { ok: false; error: string } {
    const sample = getCustomerSample(sampleId);
    if (!sample) return { ok: false, error: "Unknown customer sample." };
    const fields = simulateCustomerExtraction(sample);
    const match = matchCustomerEntities(this.snap, {
      customerName: fields.customerName.value,
      vehicleRegistration: fields.vehicleRegistration.value,
      bookingCode: fields.bookingCode.value,
    });
    const record: CustomerInvoiceExtraction = {
      id: uid("ciex"),
      workspaceId: this.workspaceId,
      code: `CIX-${String((this.snap.customerInvoiceExtractions ?? []).length + 1).padStart(4, "0")}`,
      status: customerExtractionNeedsReview({
        ...fields,
        matchedCustomerId: match.customer?.id ?? null,
        matchedVehicleId: match.vehicle?.id ?? null,
        matchedBookingId: match.booking?.id ?? null,
        matchedAgreementId: match.agreementId,
      } as CustomerInvoiceExtraction)
        ? "NeedsReview"
        : "Extracted",
      sampleId: sample.id,
      fileName: sample.fileName,
      mimeType: sample.mimeType,
      fileSizeBytes: 100_000,
      blobKey: null,
      ...fields,
      matchedCustomerId: match.customer?.id ?? null,
      matchedVehicleId: match.vehicle?.id ?? null,
      matchedBookingId: match.booking?.id ?? null,
      matchedAgreementId: match.agreementId,
      savedInvoiceId: null,
      currency: "INR",
      activityHistory: [
        buildCustomerExtractionActivity("Uploaded", "Demo user", `Sample ${sample.title}`),
        buildCustomerExtractionActivity(
          "Extracted",
          "Simulated extractor",
          match.conflicts.join("; ") || "Matched entities",
        ),
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      extractedAt: new Date().toISOString(),
      reviewedAt: null,
      approvedAt: null,
    };
    this.snap = {
      ...this.snap,
      customerInvoiceExtractions: [...(this.snap.customerInvoiceExtractions ?? []), record],
    };
    this.emit();
    return { ok: true, record };
  }

  uploadCustomerInvoiceFile(input: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    blobKey: string | null;
  }): { ok: true; record: CustomerInvoiceExtraction } | { ok: false; error: string } {
    const uploadError = validateUploadFile({
      name: input.fileName,
      type: input.mimeType,
      size: input.fileSizeBytes,
    });
    if (uploadError) return { ok: false, error: uploadError };
    const sampleId = resolveCustomerSampleFromFileName(input.fileName);
    const empty = emptyCustomerExtractionFields();
    const record: CustomerInvoiceExtraction = {
      id: uid("ciex"),
      workspaceId: this.workspaceId,
      code: `CIX-${String((this.snap.customerInvoiceExtractions ?? []).length + 1).padStart(4, "0")}`,
      status: "Uploaded",
      sampleId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      blobKey: input.blobKey,
      ...empty,
      matchedCustomerId: null,
      matchedVehicleId: null,
      matchedBookingId: null,
      matchedAgreementId: null,
      savedInvoiceId: null,
      currency: "INR",
      activityHistory: [
        buildCustomerExtractionActivity("Uploaded", "Demo user", input.fileName),
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      extractedAt: null,
      reviewedAt: null,
      approvedAt: null,
    };
    this.snap = {
      ...this.snap,
      customerInvoiceExtractions: [...(this.snap.customerInvoiceExtractions ?? []), record],
    };
    this.emit();
    return { ok: true, record };
  }

  runCustomerExtraction(
    id: string,
  ): { ok: true; record: CustomerInvoiceExtraction } | { ok: false; error: string } {
    const existing = (this.snap.customerInvoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction not found." };
    const sampleId =
      (existing.sampleId as CustomerSampleId | null) ??
      resolveCustomerSampleFromFileName(existing.fileName);
    if (!sampleId) {
      return {
        ok: false,
        error: "No demo sample match for this file. Use a customer sample invoice for simulated extraction.",
      };
    }
    const sample = getCustomerSample(sampleId)!;
    const fields = simulateCustomerExtraction(sample);
    const match = matchCustomerEntities(this.snap, {
      customerName: fields.customerName.value,
      vehicleRegistration: fields.vehicleRegistration.value,
      bookingCode: fields.bookingCode.value,
    });
    const draft = {
      ...existing,
      ...fields,
      sampleId,
      matchedCustomerId: match.customer?.id ?? null,
      matchedVehicleId: match.vehicle?.id ?? null,
      matchedBookingId: match.booking?.id ?? null,
      matchedAgreementId: match.agreementId,
    } as CustomerInvoiceExtraction;
    const status = customerExtractionNeedsReview(draft) ? "NeedsReview" : "Extracted";
    const record: CustomerInvoiceExtraction = {
      ...draft,
      status,
      extractedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildCustomerExtractionActivity(
          "Extracted",
          "Simulated extractor",
          match.conflicts.join("; ") || "Extraction complete",
          existing.status,
          status,
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      customerInvoiceExtractions: (this.snap.customerInvoiceExtractions ?? []).map((r) =>
        r.id === id ? record : r,
      ),
    };
    this.emit();
    return { ok: true, record };
  }

  updateCustomerExtraction(
    id: string,
    patch: Partial<{
      invoiceNumber: string;
      invoiceDate: string;
      dueDate: string;
      customerName: string;
      customerPhone: string;
      customerEmail: string;
      customerGstin: string;
      billingAddress: string;
      vehicleRegistration: string;
      bookingCode: string;
      rentalStart: string;
      rentalEnd: string;
      rentalCharges: number;
      additionalCharges: number;
      discountAmount: number;
      taxableAmount: number;
      cgst: number;
      sgst: number;
      igst: number;
      invoiceTotal: number;
      matchedCustomerId: string | null;
      matchedVehicleId: string | null;
      matchedBookingId: string | null;
    }>,
  ): { ok: true; record: CustomerInvoiceExtraction } | { ok: false; error: string } {
    const existing = (this.snap.customerInvoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction not found." };
    const touch = <T,>(prev: ExtractedField<T>, next: T | undefined): ExtractedField<T> => {
      if (next === undefined) return prev;
      return {
        ...prev,
        value: next,
        reviewStatus: "Corrected",
        uncertain: false,
        confidence: Math.max(prev.confidence, 0.99),
      };
    };
    const record: CustomerInvoiceExtraction = {
      ...existing,
      invoiceNumber: touch(existing.invoiceNumber, patch.invoiceNumber),
      invoiceDate: touch(existing.invoiceDate, patch.invoiceDate),
      dueDate: touch(existing.dueDate, patch.dueDate),
      customerName: touch(existing.customerName, patch.customerName),
      customerPhone: touch(existing.customerPhone, patch.customerPhone),
      customerEmail: touch(existing.customerEmail, patch.customerEmail),
      customerGstin: touch(existing.customerGstin, patch.customerGstin),
      billingAddress: touch(existing.billingAddress, patch.billingAddress),
      vehicleRegistration: touch(existing.vehicleRegistration, patch.vehicleRegistration),
      bookingCode: touch(existing.bookingCode, patch.bookingCode),
      rentalStart: touch(existing.rentalStart, patch.rentalStart),
      rentalEnd: touch(existing.rentalEnd, patch.rentalEnd),
      rentalCharges: touch(existing.rentalCharges, patch.rentalCharges),
      additionalCharges: touch(existing.additionalCharges, patch.additionalCharges),
      discountAmount: touch(existing.discountAmount, patch.discountAmount),
      taxableAmount: touch(existing.taxableAmount, patch.taxableAmount),
      cgst: touch(existing.cgst, patch.cgst),
      sgst: touch(existing.sgst, patch.sgst),
      igst: touch(existing.igst, patch.igst),
      invoiceTotal: touch(existing.invoiceTotal, patch.invoiceTotal),
      matchedCustomerId:
        patch.matchedCustomerId !== undefined ? patch.matchedCustomerId : existing.matchedCustomerId,
      matchedVehicleId:
        patch.matchedVehicleId !== undefined ? patch.matchedVehicleId : existing.matchedVehicleId,
      matchedBookingId:
        patch.matchedBookingId !== undefined ? patch.matchedBookingId : existing.matchedBookingId,
      status: "Reviewed",
      reviewedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildCustomerExtractionActivity("Reviewed", "Demo user", "Fields corrected", existing.status, "Reviewed"),
      ],
    };
    this.snap = {
      ...this.snap,
      customerInvoiceExtractions: (this.snap.customerInvoiceExtractions ?? []).map((r) =>
        r.id === id ? record : r,
      ),
    };
    this.emit();
    return { ok: true, record };
  }

  approveCustomerExtraction(
    id: string,
  ): { ok: true; invoice: RentalInvoice; record: CustomerInvoiceExtraction } | { ok: false; error: string } {
    const existing = (this.snap.customerInvoiceExtractions ?? []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Extraction not found." };
    if (existing.savedInvoiceId) return { ok: false, error: "Already approved to an invoice." };
    const valid = validateCustomerExtractionBeforeApprove(existing);
    if (!valid.ok) return valid;

    const created = this.createRentalInvoice({
      customerId: existing.matchedCustomerId!,
      vehicleId: existing.matchedVehicleId!,
      bookingId: existing.matchedBookingId,
      agreementId: existing.matchedAgreementId,
      invoiceNumber: existing.invoiceNumber.value.trim(),
      invoiceDate: existing.invoiceDate.value || PHASE_F_AS_OF_DATE,
      dueDate: existing.dueDate.value || "2026-12-14",
      rentalStart: existing.rentalStart.value,
      rentalEnd: existing.rentalEnd.value,
      lineItems: [
        {
          type: "Rental",
          description: "Rental charges (extracted)",
          quantity: 1,
          unitRate: existing.rentalCharges.value,
          amount: existing.rentalCharges.value,
        },
        ...(existing.additionalCharges.value
          ? [
              {
                type: "Other" as const,
                description: "Additional charges (extracted)",
                quantity: 1,
                unitRate: existing.additionalCharges.value,
                amount: existing.additionalCharges.value,
              },
            ]
          : []),
      ],
      taxableAmount: existing.taxableAmount.value,
      cgst: existing.cgst.value,
      sgst: existing.sgst.value,
      igst: existing.igst.value,
      totalAmount: existing.invoiceTotal.value,
      status: "Issued",
      notes: `Approved from extraction ${existing.code}`,
      source: "CustomerExtraction",
      sourceExtractionId: existing.id,
      documentBlobKey: existing.blobKey,
      customerGstin: existing.customerGstin.value,
      billingAddress: existing.billingAddress.value,
    });
    if (!created.ok) return created;
    const invoice = created.invoice;

    const record: CustomerInvoiceExtraction = {
      ...existing,
      status: "Approved",
      savedInvoiceId: invoice.id,
      approvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      activityHistory: [
        ...existing.activityHistory,
        buildCustomerExtractionActivity(
          "Approved",
          "Demo user",
          `Created ${invoice.invoiceNumber}`,
          existing.status,
          "Approved",
        ),
      ],
    };
    this.snap = {
      ...this.snap,
      customerInvoiceExtractions: (this.snap.customerInvoiceExtractions ?? []).map((r) =>
        r.id === id ? record : r,
      ),
    };
    this.emit();
    return { ok: true, invoice, record };
  }


  generateSettlementsForPeriod(period = currentPeriod()) {
    const created: OwnerSettlement[] = [];
    for (const agr of this.snap.agreements) {
      if (agr.status !== "Active") continue;
      const exists = this.snap.settlements.some(
        (s) => s.agreementId === agr.id && s.period === period && s.status !== "Cancelled",
      );
      if (exists) continue;
      const draft = buildSettlementDraft(this.workspaceId, agr, period);
      if (!draft) continue;
      const row: OwnerSettlement = { ...draft, id: uid("set") };
      created.push(row);
    }
    if (created.length) {
      this.snap = { ...this.snap, settlements: [...this.snap.settlements, ...created] };
      this.emit();
    }
    return created;
  }

  markSettlementPaid(id: string, paidOn = new Date().toISOString().slice(0, 10)) {
    this.snap = {
      ...this.snap,
      settlements: this.snap.settlements.map((s) =>
        s.id === id ? { ...s, status: "Paid", paidOn } : s,
      ),
    };
    this.emit();
  }
}

const caches = new Map<string, CarRentalStore>();

export function getCarRentalStore(workspaceId: string): CarRentalStore {
  let s = caches.get(workspaceId);
  if (!s) {
    s = new CarRentalStore(workspaceId);
    caches.set(workspaceId, s);
  }
  return s;
}

/** Test helper — drop singleton cache between migration scenarios. */
export function clearCarRentalStoreCache() {
  caches.clear();
}

/** Test helper — inject an in-memory Storage and optional starting snapshot. */
export function createMemoryCarRentalStore(
  workspaceId: string,
  seed?: CarRentalStoreSnapshot,
  storage: CarRentalStorage | null = null,
) {
  const store = new CarRentalStore(workspaceId, storage);
  if (seed) {
    (store as unknown as { snap: CarRentalStoreSnapshot; pendingUpgrade: PendingSnapshotUpgrade | null }).snap =
      seed;
    (store as unknown as { pendingUpgrade: PendingSnapshotUpgrade | null }).pendingUpgrade = null;
  }
  return store;
}
