import {
  computeBookingPrice,
  DEMO_AS_OF_DATE,
  deriveVehicleStatusFromBookings,
  validateBookingUpsert,
} from "./booking.ts";
import { createSeedSnapshot } from "./data.ts";
import { buildSettlementDraft, currentPeriod } from "./calc.ts";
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
  Customer,
  CustomerRentalAgreement,
  ExpenseCategory,
  ExtractedField,
  InvoiceExtractionRecord,
  MaintenanceEvent,
  OwnerRentAgreement,
  OwnerSettlement,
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
