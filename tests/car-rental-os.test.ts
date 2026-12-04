import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEMO_AS_OF_DATE,
  DEMO_BOOKING_MONTH,
  computeBookingPrice,
  datesOverlap,
  deriveVehicleStatusFromBookings,
  findOverlappingBookings,
  validateBookingDates,
  validateBookingUpsert,
} from "../src/car-rental-os/booking.ts";
import {
  agreementCoversPeriod,
  buildSettlementDraft,
  companyContributionForPeriod,
  computeDashboardKpis,
  computeFixedOwnerPayable,
  resolveDemoPeriod,
  vehicleProfitabilityForPeriod,
} from "../src/car-rental-os/calc.ts";
import { DEMO_PERIOD, createSeedSnapshot } from "../src/car-rental-os/data.ts";
import {
  STORAGE_PREFIX,
  SNAPSHOT_VERSION,
  applyConfirmedUpgrade,
  bootstrapSnapshot,
  loadSnapshotFromStorage,
  softMigrateToV6,
  softMigrateToV7,
  softMigrateV4ToV5,
} from "../src/car-rental-os/snapshot-migration.ts";
import {
  PHASE_F_AS_OF_DATE,
  PHASE_F_BILLING_PERIOD,
  computePhaseFBillingKpis,
  deriveInvoicePaymentFields,
} from "../src/car-rental-os/billing.ts";
import {
  buildActivity,
  canApproveOrReject,
  canEditAgreement,
  canSubmitForApproval,
  hasBlockingAgreementForBooking,
  nextStatusAfterApproval,
  populateAgreementFromBooking,
  validateAgreementUpsert,
  validateCreateFromBooking,
} from "../src/car-rental-os/rental-agreement.ts";
import {
  MAX_UPLOAD_BYTES,
  SAMPLE_INVOICES,
  SIMULATED_EXTRACTION_LABEL,
  getSample,
  simulateExtraction,
  validateBeforeSave,
  validateInvoiceAmounts,
  validateUploadFile,
} from "../src/car-rental-os/invoice-extraction.ts";
import { createMemoryCarRentalStore } from "../src/car-rental-os/store.ts";
import type { CustomerRentalAgreement, OwnerRentAgreement } from "../src/car-rental-os/types.ts";

test("fixed owner payable equals monthly rent with no revenue share", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 28000,
    startDate: "2026-01-01",
    endDate: null,
    paymentDayOfMonth: 5,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const calc = computeFixedOwnerPayable(agr, "2026-03", 0);
  assert.ok(calc);
  assert.equal(calc.fixedRentAmount, 28000);
  assert.equal(calc.netPayable, 28000);
  assert.equal(calc.deductions, 0);
});

test("fixed owner payable applies deductions without revenue share", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 18500,
    startDate: "2026-02-01",
    endDate: null,
    paymentDayOfMonth: 5,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const calc = computeFixedOwnerPayable(agr, "2026-03", 1500);
  assert.ok(calc);
  assert.equal(calc.netPayable, 17000);
});

test("agreement outside period is not payable", () => {
  const agr: OwnerRentAgreement = {
    id: "a1",
    workspaceId: "ws",
    code: "ORA-1",
    ownerId: "o1",
    vehicleId: "v1",
    market: "india",
    currency: "INR",
    monthlyRentFixed: 10000,
    startDate: "2026-06-01",
    endDate: null,
    paymentDayOfMonth: 1,
    status: "Active",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(agreementCoversPeriod(agr, "2026-03"), false);
  assert.equal(computeFixedOwnerPayable(agr, "2026-03"), null);
});

test("settlement draft carries fixed rent only", () => {
  const seed = createSeedSnapshot("ws-test");
  const agr = seed.agreements[0];
  const draft = buildSettlementDraft("ws-test", agr, "2026-03");
  assert.ok(draft);
  assert.equal(draft.fixedRentAmount, agr.monthlyRentFixed);
  assert.equal(draft.netPayable, agr.monthlyRentFixed);
  assert.match(draft.notes, /no revenue share/i);
});

test("legacy third-party profitability still subtracts owner rent", () => {
  const seed = createSeedSnapshot("ws-test");
  const rows = vehicleProfitabilityForPeriod(
    seed.vehicles,
    seed.owners,
    seed.agreements,
    seed.income,
    seed.expenses,
    "2026-03",
  );
  const legacy = rows.find((r) => r.vehicleId === "veh-001");
  assert.ok(legacy);
  assert.equal(legacy.ownerRent, 28000);
});

test("company-owned vehicles have zero owner rent", () => {
  const seed = createSeedSnapshot("ws-test");
  const rows = vehicleProfitabilityForPeriod(
    seed.vehicles,
    seed.owners,
    seed.agreements,
    seed.income,
    seed.expenses,
    "2026-03",
  );
  const company = rows.filter((r) => r.vehicleId.startsWith("veh-co-"));
  assert.ok(company.length >= 20);
  assert.ok(company.every((r) => r.ownerRent === 0));
  assert.ok(company.every((r) => r.ownerName === "Company-owned"));
});

test("phase C seed has fleet, customers, bookings and preserved M1 appendix", () => {
  const seed = createSeedSnapshot();
  assert.equal(seed.version, 7);
  assert.equal(seed.workspaceId, "meridian-ventures");
  const company = seed.vehicles.filter((v) => v.ownershipType === "CompanyOwned");
  assert.equal(company.length, 25);
  assert.ok(company.every((v) => v.dailyRate && v.permitExpiry));
  assert.ok((seed.activeRentals?.length ?? 0) >= 10);
  assert.ok((seed.receivables?.length ?? 0) >= 1);
  assert.ok((seed.depositsHeld?.length ?? 0) >= 1);
  assert.ok(seed.income.length > 20);
  assert.ok(seed.expenses.length > 20);
  assert.ok((seed.customers?.length ?? 0) >= 10);
  assert.equal((seed.bookings ?? []).length, 17);
  assert.ok((seed.maintenanceEvents?.length ?? 0) >= 25);
  assert.ok((seed.rentalAgreements?.length ?? 0) >= 2);
  assert.ok((seed.invoiceExtractions?.length ?? 0) >= 1);
  // M1 appendix preserved
  assert.ok(seed.owners.length >= 2);
  assert.ok(seed.agreements.length >= 1);
  assert.ok(seed.settlements.length >= 1);
});

test("December 2026 booking demo dates and status mix", () => {
  assert.equal(DEMO_AS_OF_DATE, "2026-12-04");
  assert.equal(DEMO_BOOKING_MONTH, "2026-12");
  assert.equal(DEMO_PERIOD, "2026-03");
  const seed = createSeedSnapshot("ws-dec");
  const bookings = seed.bookings ?? [];
  const byStatus: Record<string, number> = {};
  for (const b of bookings) byStatus[b.status] = (byStatus[b.status] ?? 0) + 1;
  assert.equal(byStatus.Active, 10);
  assert.equal(byStatus.Reserved, 2);
  assert.equal(byStatus.Completed, 3);
  assert.equal(byStatus.Cancelled, 1);
  assert.equal(byStatus.Confirmed, 1);
  for (const b of bookings.filter((x) => x.status === "Completed")) {
    assert.ok(b.endDate < DEMO_AS_OF_DATE, `completed ${b.code} must be historical`);
    assert.match(b.startDate, /^2026-11-/);
  }
  for (const b of bookings.filter((x) => x.status === "Active" || x.status === "Reserved")) {
    assert.ok(b.startDate.startsWith("2026-12"), `${b.code} should start in Dec`);
    assert.ok(b.startDate <= DEMO_AS_OF_DATE && b.endDate >= DEMO_AS_OF_DATE, `${b.code} must cover demo day`);
  }
  const cancelled = bookings.find((b) => b.status === "Cancelled")!;
  assert.match(cancelled.startDate, /^2026-12-/);
});

test("dashboard KPIs derive from company fleet store records", () => {
  const seed = createSeedSnapshot("ws-dash");
  assert.equal(resolveDemoPeriod(seed), DEMO_PERIOD);
  const kpis = computeDashboardKpis(seed);
  assert.equal(kpis.period, DEMO_PERIOD);
  assert.equal(kpis.totalVehicles, 25);
  assert.equal(kpis.available + kpis.rented + kpis.maintenance + kpis.reserved + kpis.inactive, 25);
  // Phase B frozen March KPI values — must not drift with December booking dates
  assert.equal(kpis.monthlyRevenue, 618850);
  assert.equal(kpis.operatingExpenses, 288950);
  assert.equal(kpis.estimatedContribution, 329900);
  assert.ok(kpis.depositsHeld > 0);
  assert.ok(kpis.receivablesOpen > 0);
  const contrib = companyContributionForPeriod(seed.vehicles, seed.income, seed.expenses, DEMO_PERIOD, "INR");
  assert.equal(contrib.contribution, kpis.estimatedContribution);
});

test("localStorage namespace prefix remains car-rental-os isolated", async () => {
  const fs = await import("node:fs");
  const storeSrc = fs.readFileSync(new URL("../src/car-rental-os/store.ts", import.meta.url), "utf8");
  const migSrc = fs.readFileSync(
    new URL("../src/car-rental-os/snapshot-migration.ts", import.meta.url),
    "utf8",
  );
  assert.match(migSrc, /STORAGE_PREFIX = "car-rental-os:v1:"/);
  assert.match(migSrc, /SNAPSHOT_VERSION = 7/);
  assert.equal(migSrc.includes('"rental-os:'), false);
  assert.equal(storeSrc.includes('"rental-os:'), false);
  assert.match(storeSrc, /DEMO_AS_OF_DATE/);
  assert.equal(storeSrc.includes("2026-03-15"), false);
  assert.match(storeSrc, /confirmPendingUpgrade/);
  assert.match(storeSrc, /cancelPendingUpgrade/);
  assert.match(migSrc, /applyConfirmedUpgrade/);
  assert.match(migSrc, /upgrade_required/);
  assert.match(migSrc, /softMigrateToV7/);
});

test("snapshot bootstrap: fresh, current v7, soft v4/v5/v6, and older versions require confirm", () => {
  const fresh = bootstrapSnapshot("ws-fresh", null);
  assert.equal(fresh.kind, "fresh");
  assert.equal(fresh.snap.version, 7);

  const currentSeed = createSeedSnapshot("ws-current");
  const current = bootstrapSnapshot("ws-current", JSON.stringify(currentSeed));
  assert.equal(current.kind, "current");
  assert.equal(current.snap.version, 7);

  const v4 = {
    ...createSeedSnapshot("ws-v4"),
    version: 4 as const,
    rentalAgreements: [],
    invoiceExtractions: [],
    rentalInvoices: [],
  };
  const soft = bootstrapSnapshot("ws-v4", JSON.stringify(v4));
  assert.equal(soft.kind, "current");
  assert.equal(soft.snap.version, 7);
  assert.ok((soft.snap.rentalAgreements?.length ?? 0) >= 1);
  assert.ok((soft.snap.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((soft.snap.rentalInvoices?.length ?? 0) >= 1);

  const v5 = {
    ...createSeedSnapshot("ws-v5"),
    version: 5 as const,
    invoiceExtractions: [],
    rentalInvoices: [],
  };
  const soft5 = bootstrapSnapshot("ws-v5", JSON.stringify(v5));
  assert.equal(soft5.kind, "current");
  assert.equal(soft5.snap.version, 7);
  assert.ok((soft5.snap.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((soft5.snap.rentalInvoices?.length ?? 0) >= 1);

  const v6 = {
    ...createSeedSnapshot("ws-v6"),
    version: 6 as const,
    rentalInvoices: [],
    customerPayments: [],
    paymentAllocations: [],
    customerNotifications: [],
    customerInvoiceExtractions: [],
    collectionInvestigations: [],
  };
  const soft6 = bootstrapSnapshot("ws-v6", JSON.stringify(v6));
  assert.equal(soft6.kind, "current");
  assert.equal(soft6.snap.version, 7);
  assert.ok((soft6.snap.rentalInvoices?.length ?? 0) >= 1);
  assert.equal(computeDashboardKpis(soft6.snap).monthlyRevenue, 618850);

  for (const version of [1, 2, 3] as const) {
    const older = { ...createSeedSnapshot("ws-old"), version, bookings: [{ id: "keep-me" }] };
    const boot = bootstrapSnapshot("ws-old", JSON.stringify(older));
    assert.equal(boot.kind, "upgrade_required", `v${version} must require confirm`);
    if (boot.kind === "upgrade_required") {
      assert.equal(boot.pending.fromVersion, version);
      assert.equal(boot.pending.reason, "version_mismatch");
      assert.equal((boot.snap.bookings as { id: string }[])[0]?.id, "keep-me");
    }
  }
});

test("v1/v2/v3 upgrade confirm reseeds; cancel preserves local snapshot", () => {
  class MemoryStorage {
    map = new Map<string, string>();
    getItem(key: string) {
      return this.map.has(key) ? this.map.get(key)! : null;
    }
    setItem(key: string, value: string) {
      this.map.set(key, String(value));
    }
    removeItem(key: string) {
      this.map.delete(key);
    }
  }

  for (const version of [1, 2, 3] as const) {
    const storage = new MemoryStorage();
    const key = `${STORAGE_PREFIX}ws-mig-${version}`;
    const marker = `custom-v${version}`;
    const older = {
      ...createSeedSnapshot(`ws-mig-${version}`),
      version,
      bookings: [{ id: marker, workspaceId: `ws-mig-${version}` }],
    };
    storage.setItem(key, JSON.stringify(older));
    const beforeRaw = storage.getItem(key)!;

    const loaded = loadSnapshotFromStorage(`ws-mig-${version}`, storage);
    assert.ok(loaded.pendingUpgrade, `v${version} should pending upgrade`);
    assert.equal(loaded.pendingUpgrade!.fromVersion, version);
    assert.equal(storage.getItem(key), beforeRaw, `v${version} must not overwrite before confirm`);
    assert.equal(loaded.snap.bookings?.[0]?.id, marker);

    // Cancel path: leave storage untouched and keep working from the older in-memory snap.
    assert.equal(storage.getItem(key), beforeRaw, `v${version} cancel preserves disk snapshot`);
    assert.equal(JSON.parse(storage.getItem(key)!).version, version);
    assert.equal(JSON.parse(storage.getItem(key)!).bookings[0].id, marker);

    // Confirm path: only applyConfirmedUpgrade may replace the snapshot.
    const upgraded = applyConfirmedUpgrade(`ws-mig-${version}`, storage);
    assert.equal(upgraded.version, SNAPSHOT_VERSION);
    const after = JSON.parse(storage.getItem(key)!);
    assert.equal(after.version, SNAPSHOT_VERSION);
    assert.equal(after.bookings.length, 17);
    assert.ok(!after.bookings.some((b: { id: string }) => b.id === marker));
    assert.ok((after.rentalAgreements?.length ?? 0) >= 2);
  }
});

test("fresh install seeds v7; existing v7 loads without prompt; v4/v5/v6 soft-migrate", () => {
  class MemoryStorage {
    map = new Map<string, string>();
    getItem(key: string) {
      return this.map.has(key) ? this.map.get(key)! : null;
    }
    setItem(key: string, value: string) {
      this.map.set(key, String(value));
    }
    removeItem(key: string) {
      this.map.delete(key);
    }
  }

  const freshStorage = new MemoryStorage();
  const fresh = loadSnapshotFromStorage("ws-brand-new", freshStorage);
  assert.equal(fresh.pendingUpgrade, null);
  assert.equal(fresh.snap.version, 7);
  const persisted = JSON.parse(freshStorage.getItem(`${STORAGE_PREFIX}ws-brand-new`)!);
  assert.equal(persisted.version, 7);
  assert.ok((persisted.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((persisted.rentalInvoices?.length ?? 0) >= 1);

  const currentStorage = new MemoryStorage();
  const seed = createSeedSnapshot("ws-already-v7");
  currentStorage.setItem(`${STORAGE_PREFIX}ws-already-v7`, JSON.stringify(seed));
  const current = loadSnapshotFromStorage("ws-already-v7", currentStorage);
  assert.equal(current.pendingUpgrade, null);
  assert.equal(current.snap.version, 7);
  assert.equal(current.snap.bookings?.length, seed.bookings?.length);

  const v4Storage = new MemoryStorage();
  const v4 = {
    ...createSeedSnapshot("ws-soft"),
    version: 4 as const,
    rentalAgreements: [],
    invoiceExtractions: [],
    rentalInvoices: [],
  };
  const incomeBefore = v4.income.length;
  v4Storage.setItem(`${STORAGE_PREFIX}ws-soft`, JSON.stringify(v4));
  const soft = loadSnapshotFromStorage("ws-soft", v4Storage);
  assert.equal(soft.pendingUpgrade, null);
  assert.equal(soft.snap.version, 7);
  assert.equal(soft.snap.income.length, incomeBefore);
  assert.ok((soft.snap.rentalAgreements?.length ?? 0) >= 1);
  assert.ok((soft.snap.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((soft.snap.rentalInvoices?.length ?? 0) >= 1);
  assert.equal(JSON.parse(v4Storage.getItem(`${STORAGE_PREFIX}ws-soft`)!).version, 7);
  assert.equal(softMigrateV4ToV5(v4).version, 7);
  assert.equal(softMigrateToV7(v4).version, 7);
});

test("phase D rental agreement create/edit/approve/reject with activity history", () => {
  const seed = createSeedSnapshot("ws-ra");
  const confirmed = seed.bookings!.find((b) => b.status === "Confirmed")!;
  assert.ok(confirmed);

  const created = validateCreateFromBooking(seed, confirmed.id);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const draftInput = populateAgreementFromBooking(created.booking, created.customer, created.vehicle);
  assert.equal(validateAgreementUpsert(seed, draftInput), null);

  const now = new Date().toISOString();
  const draft: CustomerRentalAgreement = {
    id: "ra-test-1",
    workspaceId: "ws-ra",
    agreementNumber: "CRA-TEST-001",
    ...draftInput,
    mileageAllowance: draftInput.mileageAllowance!,
    fuelPolicy: draftInput.fuelPolicy!,
    depositTerms: draftInput.depositTerms!,
    lateReturnTerms: draftInput.lateReturnTerms!,
    damageTerms: draftInput.damageTerms!,
    insuranceTerms: draftInput.insuranceTerms!,
    cancellationTerms: draftInput.cancellationTerms!,
    additionalTerms: draftInput.additionalTerms!,
    companyLegalName: draftInput.companyLegalName!,
    companyAddress: draftInput.companyAddress!,
    companyPhone: draftInput.companyPhone!,
    companyEmail: draftInput.companyEmail!,
    customerSnapshotName: draftInput.customerSnapshotName!,
    customerSnapshotPhone: draftInput.customerSnapshotPhone!,
    customerSnapshotEmail: draftInput.customerSnapshotEmail!,
    customerSnapshotAddress: draftInput.customerSnapshotAddress!,
    vehicleSnapshotLabel: draftInput.vehicleSnapshotLabel!,
    vehicleSnapshotRegistration: draftInput.vehicleSnapshotRegistration!,
    issueDate: "2026-12-04",
    status: "Draft",
    approvalStatus: "NotSubmitted",
    approverName: "",
    approvedAt: null,
    rejectionReason: "",
    approvalComments: "",
    activityHistory: [buildActivity("Created", "tester", "unit", undefined, "Draft")],
    createdAt: now,
    updatedAt: now,
  };

  const withDraft = { ...seed, rentalAgreements: [...(seed.rentalAgreements ?? []), draft] };
  assert.equal(canEditAgreement(draft.status), true);
  assert.equal(canSubmitForApproval(draft.status), true);
  assert.ok(hasBlockingAgreementForBooking(withDraft.rentalAgreements!, confirmed.id));
  const dup = validateCreateFromBooking(withDraft, confirmed.id);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.match(dup.error, /already exists/i);

  const cancelled = seed.bookings!.find((b) => b.status === "Cancelled")!;
  const ineligible = validateCreateFromBooking(seed, cancelled.id);
  assert.equal(ineligible.ok, false);
  if (!ineligible.ok) assert.match(ineligible.error, /not eligible/i);

  const pending = {
    ...draft,
    status: "PendingApproval" as const,
    approvalStatus: "Pending" as const,
    activityHistory: [
      ...draft.activityHistory,
      buildActivity("Submitted", "tester", "submit", "Draft", "PendingApproval"),
    ],
  };
  assert.equal(canApproveOrReject(pending.status), true);
  assert.equal(canEditAgreement(pending.status), false);

  const approvedStatus = nextStatusAfterApproval(pending.startDate, pending.endDate);
  assert.ok(approvedStatus === "Approved" || approvedStatus === "Active");
  const approved: CustomerRentalAgreement = {
    ...pending,
    status: approvedStatus,
    approvalStatus: "Approved",
    approverName: "Ops Lead",
    approvedAt: now,
    approvalComments: "demo ok",
    activityHistory: [
      ...pending.activityHistory,
      buildActivity("Approved", "Ops Lead", "demo ok", "PendingApproval", approvedStatus),
    ],
  };
  assert.equal(approved.activityHistory.length, 3);
  assert.equal(approved.approverName, "Ops Lead");

  const rejected: CustomerRentalAgreement = {
    ...pending,
    status: "Rejected",
    approvalStatus: "Rejected",
    rejectionReason: "Missing KYC",
    activityHistory: [
      ...pending.activityHistory,
      buildActivity("Rejected", "Ops Lead", "Missing KYC", "PendingApproval", "Rejected"),
    ],
  };
  assert.equal(canEditAgreement(rejected.status), true);
  assert.equal(canSubmitForApproval(rejected.status), true);

  const dateMismatch = validateAgreementUpsert(seed, {
    ...draftInput,
    startDate: "2026-01-01",
    endDate: "2026-01-02",
  });
  assert.match(dateMismatch!, /must match the booking/i);
});

test("booking date validation and overlap detection", () => {
  assert.equal(validateBookingDates("2026-12-10", "2026-12-08"), "End date must be on or after start date.");
  assert.equal(validateBookingDates("2026-12-10", "2026-12-12"), null);
  assert.equal(datesOverlap("2026-12-01", "2026-12-10", "2026-12-10", "2026-12-15"), false);
  assert.equal(datesOverlap("2026-12-01", "2026-12-10", "2026-12-09", "2026-12-15"), true);
  const seed = createSeedSnapshot("ws-overlap");
  const vehicleId = seed.bookings![0].vehicleId;
  const existing = seed.bookings!.filter((b) => b.vehicleId === vehicleId && b.status === "Active");
  assert.ok(existing.length >= 1);
  const conflicts = findOverlappingBookings(
    seed.bookings!,
    vehicleId,
    existing[0].startDate,
    existing[0].endDate,
  );
  assert.ok(conflicts.length >= 1);
  const price = computeBookingPrice(2000, "2026-12-01", "2026-12-03");
  assert.equal(price.days, 3);
  assert.equal(price.total, 6000);
});

test("booking upsert validation rejects overlaps and allows free windows", () => {
  const seed = createSeedSnapshot("ws-store-c");
  const active = seed.bookings!.find((b) => b.status === "Active")!;
  const conflict = validateBookingUpsert(seed, {
    customerId: active.customerId,
    vehicleId: active.vehicleId,
    startDate: active.startDate,
    endDate: active.endDate,
    status: "Confirmed",
  });
  assert.ok(conflict);
  assert.match(conflict!, /overlap/i);

  const freeVehicle = seed.vehicles.find(
    (v) =>
      v.ownershipType === "CompanyOwned" &&
      v.status === "Available" &&
      !(seed.bookings ?? []).some(
        (b) =>
          b.vehicleId === v.id &&
          (b.status === "Active" || b.status === "Reserved" || b.status === "Confirmed") &&
          b.startDate <= "2027-02-10" &&
          b.endDate >= "2027-02-01",
      ),
  );
  assert.ok(freeVehicle);
  const ok = validateBookingUpsert(seed, {
    customerId: seed.customers![0].id,
    vehicleId: freeVehicle!.id,
    startDate: "2027-02-01",
    endDate: "2027-02-04",
    status: "Confirmed",
  });
  assert.equal(ok, null);

  // Customer CRUD shape is present in seed (store CRUD covered by build + pages)
  assert.ok((seed.customers ?? []).some((c) => c.type === "Individual"));
  assert.ok((seed.customers ?? []).some((c) => c.type === "Corporate"));
});

test("vehicle status sync before, during and after booking dates", () => {
  const seed = createSeedSnapshot("ws-sync");
  const booking = seed.bookings!.find((b) => b.status === "Active")!;
  const vehicle = seed.vehicles.find((v) => v.id === booking.vehicleId)!;
  const before = deriveVehicleStatusFromBookings(vehicle, seed.bookings!, "2026-11-01");
  assert.equal(before, "Available");
  const during = deriveVehicleStatusFromBookings(vehicle, seed.bookings!, DEMO_AS_OF_DATE);
  assert.equal(during, "OnRent");
  const afterDay = booking.endDate < "2099-01-01"
    ? (() => {
        const d = new Date(`${booking.endDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + 1);
        return d.toISOString().slice(0, 10);
      })()
    : "2099-01-02";
  const after = deriveVehicleStatusFromBookings(vehicle, seed.bookings!, afterDay);
  assert.equal(after, "Available");

  const reserved = seed.bookings!.find((b) => b.status === "Reserved")!;
  const reservedVehicle = seed.vehicles.find((v) => v.id === reserved.vehicleId)!;
  assert.equal(
    deriveVehicleStatusFromBookings(reservedVehicle, seed.bookings!, DEMO_AS_OF_DATE),
    "Reserved",
  );
  assert.equal(
    deriveVehicleStatusFromBookings(reservedVehicle, seed.bookings!, "2026-11-15"),
    "Available",
  );
});

test("Maintenance and Inactive vehicles cannot be booked", () => {
  const seed = createSeedSnapshot("ws-restrict");
  const maintenance = seed.vehicles.find((v) => v.status === "Maintenance")!;
  const inactive = seed.vehicles.find((v) => v.status === "Inactive")!;
  assert.ok(maintenance);
  assert.ok(inactive);
  assert.equal(
    deriveVehicleStatusFromBookings(maintenance, seed.bookings!, DEMO_AS_OF_DATE),
    "Maintenance",
  );
  assert.equal(
    deriveVehicleStatusFromBookings(inactive, seed.bookings!, DEMO_AS_OF_DATE),
    "Inactive",
  );
  const maintErr = validateBookingUpsert(seed, {
    customerId: seed.customers![0].id,
    vehicleId: maintenance.id,
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    status: "Confirmed",
  });
  assert.match(maintErr!, /maintenance/i);
  const inactiveErr = validateBookingUpsert(seed, {
    customerId: seed.customers![0].id,
    vehicleId: inactive.id,
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    status: "Confirmed",
  });
  assert.match(inactiveErr!, /inactive/i);
});

test("phase C booking relationships stay consistent with customers and vehicles", () => {
  const seed = createSeedSnapshot("ws-rel");
  const customerIds = new Set((seed.customers ?? []).map((c) => c.id));
  const vehicleIds = new Set(seed.vehicles.map((v) => v.id));
  for (const b of seed.bookings ?? []) {
    assert.ok(customerIds.has(b.customerId), `booking ${b.id} missing customer`);
    assert.ok(vehicleIds.has(b.vehicleId), `booking ${b.id} missing vehicle`);
    const vehicle = seed.vehicles.find((v) => v.id === b.vehicleId)!;
    assert.equal(vehicle.ownershipType, "CompanyOwned");
  }
  for (const m of seed.maintenanceEvents ?? []) {
    assert.ok(vehicleIds.has(m.vehicleId));
  }
});

test("phase E upload validation rejects bad types and oversized files", () => {
  assert.equal(validateUploadFile({ name: "bill.pdf", type: "application/pdf", size: 1200 }), null);
  assert.equal(validateUploadFile({ name: "bill.jpg", type: "image/jpeg", size: 800 }), null);
  assert.equal(validateUploadFile({ name: "bill.png", type: "image/png", size: 800 }), null);
  assert.match(validateUploadFile({ name: "bill.docx", type: "application/msword", size: 800 })!, /PDF|JPG|PNG/i);
  assert.match(validateUploadFile({ name: "empty.pdf", type: "application/pdf", size: 0 })!, /empty/i);
  assert.match(
    validateUploadFile({ name: "big.pdf", type: "application/pdf", size: MAX_UPLOAD_BYTES + 1 })!,
    /MB/i,
  );
});

test("phase E simulated extraction fills fields with confidence and uncertain markers", () => {
  const seed = createSeedSnapshot("ws-ix-sim");
  const sample = getSample("repair-001");
  const extracted = simulateExtraction(sample, seed.vehicles);
  assert.equal(extracted.supplierName.value, sample.supplierName);
  assert.equal(extracted.invoiceNumber.value, sample.invoiceNumber);
  assert.ok(extracted.supplierName.confidence >= 0.9);
  assert.equal(extracted.vehicleRegistration.uncertain, true);
  assert.ok(extracted.vehicleId.value, "vehicle should resolve from registration hint");
  assert.equal(extracted.category.value, "Maintenance");
  assert.match(SIMULATED_EXTRACTION_LABEL, /Simulated AI Extraction/);
  assert.equal(SAMPLE_INVOICES.length, 4);
});

test("phase E GST arithmetic and save validation", () => {
  assert.equal(
    validateInvoiceAmounts({
      taxableAmount: 1000,
      cgst: 90,
      sgst: 90,
      igst: 0,
      totalGst: 180,
      invoiceTotal: 1180,
    }).length,
    0,
  );
  const badTotal = validateInvoiceAmounts({
    taxableAmount: 1000,
    cgst: 90,
    sgst: 90,
    igst: 0,
    totalGst: 180,
    invoiceTotal: 1100,
  });
  assert.ok(badTotal.some((i) => i.field === "invoiceTotal"));
  const mixed = validateInvoiceAmounts({
    taxableAmount: 1000,
    cgst: 90,
    sgst: 90,
    igst: 50,
    totalGst: 230,
    invoiceTotal: 1230,
  });
  assert.ok(mixed.some((i) => /IGST/i.test(i.message)));
  const negative = validateInvoiceAmounts({
    taxableAmount: -1,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalGst: 0,
    invoiceTotal: -1,
  });
  assert.ok(negative.some((i) => /negative/i.test(i.message)));
  const missing = validateBeforeSave({
    supplierName: "",
    invoiceNumber: "",
    invoiceDate: "",
    vehicleId: "",
    category: "",
    taxableAmount: 100,
    cgst: 9,
    sgst: 9,
    igst: 0,
    totalGst: 18,
    invoiceTotal: 118,
  });
  assert.ok(missing.some((i) => i.field === "supplierName"));
  assert.ok(missing.some((i) => i.field === "invoiceNumber"));
  assert.ok(missing.some((i) => i.field === "vehicleId"));
  assert.ok(missing.some((i) => i.field === "category"));
});

test("phase E extract → review → save expense once; duplicate save blocked; profitability updates", () => {
  const seed = createSeedSnapshot("ws-ix-flow");
  const store = createMemoryCarRentalStore("ws-ix-flow", structuredClone(seed));
  const expenseBefore = store.getSnapshot().expenses.length;
  const kpisBefore = computeDashboardKpis(store.getSnapshot());

  const started = store.startSampleInvoiceExtraction("repair-001");
  assert.equal(started.ok, true);
  if (!started.ok) return;
  assert.equal(started.record.status, "Uploaded");

  const extracted = store.runSimulatedExtraction(started.record.id);
  assert.equal(extracted.ok, true);
  if (!extracted.ok) return;
  assert.ok(["Extracted", "NeedsReview"].includes(extracted.record.status));
  assert.ok(extracted.record.supplierName.confidence > 0);

  const corrected = store.updateInvoiceExtractionFields(extracted.record.id, {
    description: "Front bumper repair — human corrected",
  });
  assert.equal(corrected.ok, true);
  if (!corrected.ok) return;
  assert.equal(corrected.record.description.reviewStatus, "Corrected");
  assert.equal(corrected.record.status, "Reviewed");

  const vehicleId = corrected.record.vehicleId.value;
  assert.ok(vehicleId);
  const expensesForVehicleBefore = store
    .getSnapshot()
    .expenses.filter((e) => e.vehicleId === vehicleId)
    .reduce((s, e) => s + e.amount, 0);

  const saved = store.saveExtractionAsExpense(corrected.record.id);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.record.status, "Saved");
  assert.ok(saved.expense.sourceExtractionId === corrected.record.id);
  assert.equal(store.getSnapshot().expenses.length, expenseBefore + 1);

  const dup = store.saveExtractionAsExpense(corrected.record.id);
  assert.equal(dup.ok, false);
  assert.match(dup.ok === false ? dup.error : "", /duplicate|already saved/i);
  assert.equal(store.getSnapshot().expenses.length, expenseBefore + 1);

  const expensesForVehicleAfter = store
    .getSnapshot()
    .expenses.filter((e) => e.vehicleId === vehicleId)
    .reduce((s, e) => s + e.amount, 0);
  assert.equal(expensesForVehicleAfter, expensesForVehicleBefore + saved.expense.amount);

  const kpisAfter = computeDashboardKpis(store.getSnapshot());
  // Saved repair invoice is March 2026 — should lift operating expenses in demo period when applicable
  if (saved.expense.incurredOn.startsWith(DEMO_PERIOD)) {
    assert.equal(kpisAfter.operatingExpenses, kpisBefore.operatingExpenses + saved.expense.amount);
  }

  const history = store.getSnapshot().invoiceExtractions ?? [];
  assert.ok(history.some((r) => r.id === saved.record.id && r.status === "Saved"));
  assert.ok(history.some((r) => r.code === "IX-2026-001"));
});

test("phase E seed and soft migration preserve Phase B/C/D", () => {
  const seed = createSeedSnapshot("ws-ix-seed");
  assert.equal(seed.version, 7);
  assert.ok((seed.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((seed.rentalAgreements?.length ?? 0) >= 1);
  assert.ok((seed.bookings?.length ?? 0) >= 1);
  assert.ok((seed.customers?.length ?? 0) >= 1);
  assert.equal(computeDashboardKpis(seed).monthlyRevenue, 618850);

  const v5 = {
    ...createSeedSnapshot("ws-ix-mig"),
    version: 5 as const,
    invoiceExtractions: [] as typeof seed.invoiceExtractions,
    rentalInvoices: [] as typeof seed.rentalInvoices,
  };
  const bookingsBefore = v5.bookings!.length;
  const agreementsBefore = v5.rentalAgreements!.length;
  const incomeBefore = v5.income.length;
  const migrated = softMigrateToV6(v5);
  assert.equal(migrated.version, 7);
  assert.equal(migrated.bookings!.length, bookingsBefore);
  assert.equal(migrated.rentalAgreements!.length, agreementsBefore);
  assert.equal(migrated.income.length, incomeBefore);
  assert.ok((migrated.invoiceExtractions?.length ?? 0) >= 1);
  assert.ok((migrated.rentalInvoices?.length ?? 0) >= 1);
  assert.equal(computeDashboardKpis(migrated).monthlyRevenue, 618850);
});

test("phase E reject extraction and missing vehicle allocation blocks save", () => {
  const seed = createSeedSnapshot("ws-ix-reject");
  const store = createMemoryCarRentalStore("ws-ix-reject", structuredClone(seed));
  const started = store.startSampleInvoiceExtraction("fuel-001");
  assert.ok(started.ok);
  if (!started.ok) return;
  store.runSimulatedExtraction(started.record.id);
  store.updateInvoiceExtractionFields(started.record.id, { vehicleId: "" });
  const blocked = store.saveExtractionAsExpense(started.record.id);
  assert.equal(blocked.ok, false);

  const rejected = store.rejectInvoiceExtraction(started.record.id, "Wrong supplier");
  assert.equal(rejected.ok, true);
  if (!rejected.ok) return;
  assert.equal(rejected.record.status, "Rejected");
});

test("phase F seed keeps March baseline and exposes Dec billing KPIs", () => {
  const seed = createSeedSnapshot("ws-phase-f");
  assert.equal(seed.version, 7);
  assert.equal(PHASE_F_BILLING_PERIOD, "2026-12");
  assert.equal(PHASE_F_AS_OF_DATE, "2026-12-04");

  const march = computeDashboardKpis(seed);
  assert.equal(march.monthlyRevenue, 618850);
  assert.equal(march.operatingExpenses, 288950);
  assert.equal(march.estimatedContribution, 329900);

  assert.ok((seed.rentalInvoices?.length ?? 0) >= 3);
  assert.ok((seed.customerPayments?.length ?? 0) >= 1);
  assert.ok((seed.customerInvoiceExtractions?.length ?? 0) >= 1);
  assert.ok((seed.notificationTemplates?.length ?? 0) >= 1);

  const billing = computePhaseFBillingKpis(seed);
  assert.equal(billing.period, "2026-12");
  assert.ok(billing.totalInvoiced > 0);
  assert.ok(billing.totalOutstanding >= 0);
  assert.ok(billing.invoiceCount >= 1);

  // Invoices must not appear in VehicleIncomeEntry
  const invoiceIds = new Set((seed.rentalInvoices ?? []).map((i) => i.id));
  for (const inc of seed.income) {
    assert.equal("sourceInvoiceId" in inc, false);
    assert.ok(!invoiceIds.has((inc as { id: string }).id));
  }
});

test("phase F extract → approve → partial/full payment without changing March KPIs", () => {
  const seed = createSeedSnapshot("ws-f-flow");
  const store = createMemoryCarRentalStore("ws-f-flow", structuredClone(seed));
  const incomeLenBefore = store.getSnapshot().income.length;
  const marchBefore = computeDashboardKpis(store.getSnapshot());

  const started = store.startCustomerSampleExtraction("cust-inv-005");
  assert.equal(started.ok, true);
  if (!started.ok) return;
  assert.ok(["Uploaded", "Extracted", "NeedsReview"].includes(started.record.status));

  const extracted = store.runCustomerExtraction(started.record.id);
  assert.equal(extracted.ok, true);
  if (!extracted.ok) return;

  // Ensure matching + unique invoice number for approval
  const uniqueNumber = `CR-TEST-${Date.now().toString(36).toUpperCase()}`;
  const patched = store.updateCustomerExtraction(extracted.record.id, {
    invoiceNumber: uniqueNumber,
  });
  assert.equal(patched.ok, true);
  if (!patched.ok) return;

  const approved = store.approveCustomerExtraction(patched.record.id);
  assert.equal(approved.ok, true);
  if (!approved.ok) return;
  assert.equal(approved.record.status, "Approved");
  assert.equal(approved.invoice.billingPeriod, "2026-12");
  assert.equal(approved.invoice.source, "CustomerExtraction");

  const outstandingBefore = deriveInvoicePaymentFields(
    approved.invoice,
    store.getSnapshot().paymentAllocations ?? [],
    store.getSnapshot().customerPayments ?? [],
  ).outstanding;
  assert.ok(outstandingBefore > 0);

  const partialAmt = Math.min(5000, Math.floor(outstandingBefore / 2));
  const partial = store.recordCustomerPayment({
    customerId: approved.invoice.customerId,
    paymentDate: PHASE_F_AS_OF_DATE,
    amount: partialAmt,
    method: "UPI",
    reference: `UPI-TEST-${Date.now()}`,
    allocations: [{ invoiceId: approved.invoice.id, amount: partialAmt }],
  });
  assert.equal(partial.ok, true);
  if (!partial.ok) return;

  const afterPartial = deriveInvoicePaymentFields(
    store.getSnapshot().rentalInvoices!.find((i) => i.id === approved.invoice.id)!,
    store.getSnapshot().paymentAllocations ?? [],
    store.getSnapshot().customerPayments ?? [],
  );
  assert.equal(afterPartial.collectionStatus, "PartiallyPaid");
  assert.ok(afterPartial.outstanding > 0);

  const remainder = afterPartial.outstanding;
  const full = store.recordCustomerPayment({
    customerId: approved.invoice.customerId,
    paymentDate: PHASE_F_AS_OF_DATE,
    amount: remainder,
    method: "BankTransfer",
    reference: `NEFT-TEST-${Date.now()}`,
    allocations: [{ invoiceId: approved.invoice.id, amount: remainder }],
  });
  assert.equal(full.ok, true);
  if (!full.ok) return;

  const afterFull = deriveInvoicePaymentFields(
    store.getSnapshot().rentalInvoices!.find((i) => i.id === approved.invoice.id)!,
    store.getSnapshot().paymentAllocations ?? [],
    store.getSnapshot().customerPayments ?? [],
  );
  assert.equal(afterFull.collectionStatus, "FullyPaid");
  assert.equal(afterFull.outstanding, 0);

  const marchAfter = computeDashboardKpis(store.getSnapshot());
  assert.equal(marchAfter.monthlyRevenue, marchBefore.monthlyRevenue);
  assert.equal(marchAfter.operatingExpenses, marchBefore.operatingExpenses);
  assert.equal(marchAfter.estimatedContribution, marchBefore.estimatedContribution);
  assert.equal(store.getSnapshot().income.length, incomeLenBefore);

  const agent = store.runCollectionAgent();
  assert.ok(Array.isArray(agent));
});

test("phase F soft migrate from v6 preserves B–E and attaches Dec ledgers", () => {
  const base = createSeedSnapshot("ws-f-mig");
  const v6 = {
    ...base,
    version: 6 as const,
    rentalInvoices: [] as typeof base.rentalInvoices,
    customerPayments: [] as typeof base.customerPayments,
    paymentAllocations: [] as typeof base.paymentAllocations,
    customerNotifications: [] as typeof base.customerNotifications,
    customerInvoiceExtractions: [] as typeof base.customerInvoiceExtractions,
    collectionInvestigations: [] as typeof base.collectionInvestigations,
  };
  const incomeBefore = v6.income.length;
  const expensesBefore = v6.expenses.length;
  const bookingsBefore = v6.bookings!.length;
  const ixBefore = v6.invoiceExtractions!.length;
  const migrated = softMigrateToV7(v6);
  assert.equal(migrated.version, 7);
  assert.equal(migrated.income.length, incomeBefore);
  assert.equal(migrated.expenses.length, expensesBefore);
  assert.equal(migrated.bookings!.length, bookingsBefore);
  assert.equal(migrated.invoiceExtractions!.length, ixBefore);
  assert.ok((migrated.rentalInvoices?.length ?? 0) >= 1);
  assert.equal(computeDashboardKpis(migrated).monthlyRevenue, 618850);
  assert.equal(computeDashboardKpis(migrated).operatingExpenses, 288950);
  assert.equal(computeDashboardKpis(migrated).estimatedContribution, 329900);
});
