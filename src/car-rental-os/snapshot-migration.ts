import { createSeedSnapshot } from "./data.ts";
import { DEFAULT_NOTIFICATION_TEMPLATES } from "./notifications.ts";
import { buildPhaseFSeed } from "./phase-f-seed.ts";
import type { CarRentalStoreSnapshot } from "./types.ts";

export const STORAGE_PREFIX = "car-rental-os:v1:";
export const SNAPSHOT_VERSION = 7 as const;

/** Minimal key/value surface so Node tests can exercise migration without a browser. */
export type CarRentalStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type PendingSnapshotUpgrade = {
  fromVersion: number | null;
  reason: "version_mismatch" | "workspace_mismatch";
};

export type SnapshotBootstrap =
  | { kind: "fresh"; snap: CarRentalStoreSnapshot }
  | { kind: "current"; snap: CarRentalStoreSnapshot }
  | { kind: "upgrade_required"; snap: CarRentalStoreSnapshot; pending: PendingSnapshotUpgrade };

export function storageKey(workspaceId: string) {
  return `${STORAGE_PREFIX}${workspaceId}`;
}

function normalizeSnapshot(parsed: CarRentalStoreSnapshot): CarRentalStoreSnapshot {
  return {
    ...parsed,
    activeRentals: parsed.activeRentals ?? [],
    receivables: parsed.receivables ?? [],
    depositsHeld: parsed.depositsHeld ?? [],
    customers: parsed.customers ?? [],
    bookings: parsed.bookings ?? [],
    maintenanceEvents: parsed.maintenanceEvents ?? [],
    rentalAgreements: parsed.rentalAgreements ?? [],
    invoiceExtractions: parsed.invoiceExtractions ?? [],
    rentalInvoices: parsed.rentalInvoices ?? [],
    customerPayments: parsed.customerPayments ?? [],
    paymentAllocations: parsed.paymentAllocations ?? [],
    customerNotifications: parsed.customerNotifications ?? [],
    notificationTemplates: parsed.notificationTemplates ?? [],
    customerInvoiceExtractions: parsed.customerInvoiceExtractions ?? [],
    collectionInvestigations: parsed.collectionInvestigations ?? [],
  };
}

/**
 * Additive soft migrate to v7:
 * - keep Phase B–E operational data (including March income / legacy receivables)
 * - attach missing agreements / vendor extractions / Phase F ledgers from seed when absent
 */
export function softMigrateToV7(existing: CarRentalStoreSnapshot): CarRentalStoreSnapshot {
  const seed = createSeedSnapshot(existing.workspaceId);
  const normalized = normalizeSnapshot(existing);
  const phaseFMissing = (normalized.rentalInvoices?.length ?? 0) === 0;
  const phaseF = phaseFMissing
    ? buildPhaseFSeed({
        workspaceId: existing.workspaceId,
        customers: normalized.customers?.length ? normalized.customers : (seed.customers ?? []),
        vehicles: normalized.vehicles.length ? normalized.vehicles : seed.vehicles,
        bookings: normalized.bookings?.length ? normalized.bookings : (seed.bookings ?? []),
      })
    : null;

  return {
    ...normalized,
    version: 7,
    rentalAgreements:
      (normalized.rentalAgreements?.length ?? 0) > 0
        ? normalized.rentalAgreements
        : (seed.rentalAgreements ?? []),
    invoiceExtractions:
      (normalized.invoiceExtractions?.length ?? 0) > 0
        ? normalized.invoiceExtractions
        : (seed.invoiceExtractions ?? []),
    rentalInvoices: phaseF ? phaseF.rentalInvoices : normalized.rentalInvoices,
    customerPayments: phaseF ? phaseF.customerPayments : normalized.customerPayments,
    paymentAllocations: phaseF ? phaseF.paymentAllocations : normalized.paymentAllocations,
    customerNotifications: phaseF ? phaseF.customerNotifications : normalized.customerNotifications,
    notificationTemplates:
      (normalized.notificationTemplates?.length ?? 0) > 0
        ? normalized.notificationTemplates
        : DEFAULT_NOTIFICATION_TEMPLATES,
    customerInvoiceExtractions: phaseF
      ? phaseF.customerInvoiceExtractions
      : normalized.customerInvoiceExtractions,
    collectionInvestigations: phaseF
      ? phaseF.collectionInvestigations
      : normalized.collectionInvestigations,
  };
}

/** @deprecated use softMigrateToV7 */
export function softMigrateToV6(existing: CarRentalStoreSnapshot): CarRentalStoreSnapshot {
  return softMigrateToV7(existing);
}

/** @deprecated use softMigrateToV7 */
export function softMigrateV4ToV5(existing: CarRentalStoreSnapshot): CarRentalStoreSnapshot {
  return softMigrateToV7(existing);
}

/**
 * Resolve local snapshot without silently overwriting older versions.
 * - Missing key → fresh seed
 * - Matching v7 → load as-is
 * - v4/v5/v6 → additive soft-migrate to v7
 * - v1–v3 / mismatch → pending confirm before destructive reseed
 */
export function bootstrapSnapshot(
  workspaceId: string,
  raw: string | null,
): SnapshotBootstrap {
  if (!raw) {
    return { kind: "fresh", snap: createSeedSnapshot(workspaceId) };
  }
  try {
    const parsed = JSON.parse(raw) as CarRentalStoreSnapshot;
    if (!parsed || typeof parsed !== "object") {
      return { kind: "fresh", snap: createSeedSnapshot(workspaceId) };
    }
    if (parsed.workspaceId !== workspaceId) {
      return {
        kind: "upgrade_required",
        snap: normalizeSnapshot(parsed),
        pending: {
          fromVersion: typeof parsed.version === "number" ? parsed.version : null,
          reason: "workspace_mismatch",
        },
      };
    }
    if (parsed.version === 4 || parsed.version === 5 || parsed.version === 6) {
      return { kind: "current", snap: softMigrateToV7(parsed) };
    }
    if (parsed.version !== SNAPSHOT_VERSION) {
      return {
        kind: "upgrade_required",
        snap: normalizeSnapshot(parsed),
        pending: {
          fromVersion: typeof parsed.version === "number" ? parsed.version : null,
          reason: "version_mismatch",
        },
      };
    }
    return { kind: "current", snap: normalizeSnapshot(parsed) };
  } catch {
    return { kind: "fresh", snap: createSeedSnapshot(workspaceId) };
  }
}

export function loadSnapshotFromStorage(
  workspaceId: string,
  storage: CarRentalStorage | null,
): {
  snap: CarRentalStoreSnapshot;
  pendingUpgrade: PendingSnapshotUpgrade | null;
} {
  if (!storage) {
    return { snap: createSeedSnapshot(workspaceId), pendingUpgrade: null };
  }
  const raw = storage.getItem(storageKey(workspaceId));
  const boot = bootstrapSnapshot(workspaceId, raw);
  if (boot.kind === "fresh") {
    if (!raw) {
      storage.setItem(storageKey(workspaceId), JSON.stringify(boot.snap));
    }
    return { snap: boot.snap, pendingUpgrade: null };
  }
  if (boot.kind === "current") {
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as CarRentalStoreSnapshot;
        if (parsed?.version === 4 || parsed?.version === 5 || parsed?.version === 6) {
          storage.setItem(storageKey(workspaceId), JSON.stringify(boot.snap));
        }
      } catch {
        /* keep in-memory soft migration only */
      }
    }
    return { snap: boot.snap, pendingUpgrade: null };
  }
  return { snap: boot.snap, pendingUpgrade: boot.pending };
}

export function persistSnapshot(snap: CarRentalStoreSnapshot, storage: CarRentalStorage | null) {
  if (!storage) return;
  storage.setItem(storageKey(snap.workspaceId), JSON.stringify(snap));
}

/** Confirmed destructive upgrade for v1–v3 (or workspace mismatch). */
export function applyConfirmedUpgrade(
  workspaceId: string,
  storage: CarRentalStorage | null,
): CarRentalStoreSnapshot {
  const snap = createSeedSnapshot(workspaceId);
  persistSnapshot(snap, storage);
  return snap;
}
